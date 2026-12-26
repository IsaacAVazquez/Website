"use client";

import React, { useMemo, useState, useEffect, useId } from "react";
import { useStockData } from "@/hooks/useStockData";
import { getClientInvestmentsIndex } from "@/lib/investmentsClientData";
import { ComparisonRadarChart, type RadarDimension } from "./ComparisonRadarChart";
import { ComparisonMetricTable, type MetricRow } from "./ComparisonMetricTable";
import { ErrorState } from "./ErrorState";
import { DISPLAY_TIME_ZONE } from "@/lib/date-formatters";
import { mean } from "d3";
import type {
  Fundamentals,
  Profitability,
  MarginsData,
  BetaData,
  InvestmentsIndex,
} from "@/types/investment";

// "Jul 20, 2026" in the display zone, or null when the snapshot carries no
// usable date. `raw` is a snapshot's `lastUpdated`, a full instant, not a
// bare date, so it pins to the display zone rather than UTC.
function formatSnapshotDate(raw: string | null): string | null {
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: DISPLAY_TIME_ZONE });
}

const FALLBACK_SYMBOLS = [
  "AAPL",
  "MSFT",
  "GOOGL",
  "AMZN",
  "NVDA",
  "META",
  "AVGO",
  "ORCL",
  "CRM",
  "ADBE",
  "BRK-B",
  "JPM",
  "V",
  "MA",
  "BAC",
  "GS",
  "UNH",
  "JNJ",
  "LLY",
  "PFE",
  "ABBV",
  "TSLA",
  "WMT",
  "PG",
  "COST",
  "KO",
  "HD",
  "MCD",
  "NKE",
  "XOM",
  "CVX",
  "CAT",
  "UNP",
  "GE",
  "BA",
  "NFLX",
  "DIS",
  "NEE",
  "AMD",
  "INTC",
];

// Sorted by symbol, since the index lists them by sector with no label to say so.
function useIndexSymbols(): string[] {
  const [symbols, setSymbols] = useState<string[]>(() => [...FALLBACK_SYMBOLS].sort());
  useEffect(() => {
    getClientInvestmentsIndex()
      .then((data: InvestmentsIndex) => {
        if (data.symbols?.length > 0) setSymbols([...data.symbols].sort());
      })
      .catch(() => {});
  }, []);
  return symbols;
}

// ─── Formatting helpers ────────────────────────────────────────────────────

function fmt(v: number | null | undefined, style: "decimal" | "percent" | "currency" = "decimal"): string | null {
  if (v === null || v === undefined || isNaN(v)) return null;
  if (style === "percent") return `${v.toFixed(2)}%`;
  if (style === "currency")
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(v);
  return v.toFixed(2);
}

// ─── Absolute score benchmarks (0–100 against market norms) ───────────────
// Values are in the same units the API returns:
//   P/E, P/S, P/B  → raw ratio  (25 = 25×)
//   ROE/ROA/margin → percentage (25 = 25%)
//   Beta           → decimal    (1.2)
//   Growth         → percentage (20 = 20%)

function avg(scores: number[]): number | null {
  return mean(scores) ?? null;
}

function scoreValuation(
  pe: number | null | undefined,
  ps: number | null | undefined,
  pb: number | null | undefined,
): number | null {
  const scores: number[] = [];
  if (pe != null && isFinite(pe) && pe > 0) {
    scores.push(pe < 10 ? 95 : pe < 15 ? 82 : pe < 20 ? 68 : pe < 30 ? 52 : pe < 45 ? 35 : pe < 70 ? 20 : 8);
  }
  if (ps != null && isFinite(ps) && ps > 0) {
    scores.push(ps < 1 ? 95 : ps < 2 ? 80 : ps < 5 ? 62 : ps < 10 ? 42 : ps < 20 ? 22 : 8);
  }
  if (pb != null && isFinite(pb) && pb > 0) {
    scores.push(pb < 1 ? 95 : pb < 2 ? 82 : pb < 4 ? 65 : pb < 8 ? 45 : pb < 15 ? 25 : 8);
  }
  return avg(scores);
}

function scoreGrowth(growthRate: number | null): number | null {
  if (growthRate == null || !isFinite(growthRate)) return null;
  // growthRate is in percentage units (e.g. 25 = 25%)
  return growthRate > 30 ? 95 : growthRate > 20 ? 82 : growthRate > 10 ? 67 : growthRate > 5 ? 52 : growthRate > 0 ? 36 : growthRate > -10 ? 20 : 8;
}

function scoreProfitability(
  roe: number | null | undefined,
  roa: number | null | undefined,
  netMargin: number | null | undefined,
): number | null {
  const scores: number[] = [];
  // Below zero it's left out, as a P/E is. A profitable company that owes more than it owns has one.
  if (roe != null && isFinite(roe) && roe > 0) {
    scores.push(roe > 30 ? 95 : roe > 20 ? 80 : roe > 10 ? 65 : 42);
  }
  if (roa != null && isFinite(roa)) {
    scores.push(roa > 15 ? 95 : roa > 10 ? 80 : roa > 5 ? 65 : roa > 0 ? 42 : 10);
  }
  if (netMargin != null && isFinite(netMargin)) {
    scores.push(netMargin > 30 ? 95 : netMargin > 20 ? 80 : netMargin > 10 ? 62 : netMargin > 5 ? 44 : netMargin > 0 ? 26 : 8);
  }
  return avg(scores);
}

function scoreSafety(beta: number | null | undefined): number | null {
  if (beta == null || !isFinite(beta)) return null;
  return beta < 0.3 ? 95 : beta < 0.6 ? 82 : beta < 0.8 ? 70 : beta < 1.0 ? 60 : beta < 1.2 ? 50 : beta < 1.5 ? 36 : beta < 2.0 ? 22 : 10;
}

// ─── Growth data helpers ───────────────────────────────────────────────────

interface GrowthRecord {
  metric?: string;
  yoyGrowth?: number;
  value?: number;
  [key: string]: unknown;
}

function avgGrowth(raw: unknown): number | null {
  if (!raw || typeof raw !== "object") return null;
  const values: number[] = [];
  if (Array.isArray(raw)) {
    for (const r of raw as GrowthRecord[]) {
      const g = r.yoyGrowth ?? r.value;
      if (g !== undefined && !isNaN(Number(g))) values.push(Number(g));
    }
  } else if (!("error" in (raw as object))) {
    for (const v of Object.values(raw as Record<string, unknown>)) {
      const g = Number(v);
      if (!isNaN(g)) values.push(g);
    }
  }
  if (values.length === 0) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function findGrowthMetric(raw: unknown, keywords: string[]): number | null {
  if (!Array.isArray(raw)) return null;
  const lower = keywords.map((k) => k.toLowerCase());
  for (const r of raw as GrowthRecord[]) {
    const name = String(r.metric ?? "").toLowerCase();
    if (lower.some((k) => name.includes(k))) {
      const g = r.yoyGrowth ?? r.value;
      if (g !== undefined && !isNaN(Number(g))) return Number(g);
    }
  }
  return null;
}

// ─── Skeleton ──────────────────────────────────────────────────────────────

function Skeleton() {
  return (
    <div className="flex flex-col" style={{ rowGap: "var(--c97-sp-3)" }} role="status" aria-busy="true">
      <span className="sr-only">Loading comparison</span>
      <div className="flex justify-center">
        <span className="c97-skeleton" style={{ width: 320, height: 320, maxWidth: "100%" }} />
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex flex-col border border-[var(--c97-rule)]" style={{ padding: "var(--c97-sp-2)", rowGap: "var(--c97-sp-1)" }}>
          <span className="c97-skeleton" style={{ width: 128, height: 16 }} />
          {[1, 2, 3, 4].map((j) => (
            <span key={j} className="c97-skeleton" style={{ height: 32 }} />
          ))}
        </div>
      ))}
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────

export function ComparisonTab() {
  const SYMBOLS = useIndexSymbols();
  const [symbolA, setSymbolA] = React.useState("AAPL");
  const [symbolB, setSymbolB] = React.useState("MSFT");
  const selectId = useId();

  // ── Fetch data for stock A ──────────────────────────────────────────────
  const { data: fundA, isLoading: l1, lastUpdated: asOfA, error: e1, isNotFetched: n1, refetch: r1 } = useStockData<Fundamentals>(symbolA, "fundamentals");
  const { data: growthRawA, isLoading: l2, error: e2, isNotFetched: n2, refetch: r2 } = useStockData(symbolA, "growth");
  const { data: profA, isLoading: l3, error: e3, isNotFetched: n3, refetch: r3 } = useStockData<Profitability>(symbolA, "profitability");
  const { data: marginsRawA, isLoading: l4, error: e4, isNotFetched: n4, refetch: r4 } = useStockData<MarginsData>(symbolA, "margins");
  const { data: betaA, isLoading: l5, error: e5, isNotFetched: n5, refetch: r5 } = useStockData<BetaData>(symbolA, "beta");

  // ── Fetch data for stock B ──────────────────────────────────────────────
  const { data: fundB, isLoading: l7, lastUpdated: asOfB, error: e7, isNotFetched: n7, refetch: r7 } = useStockData<Fundamentals>(symbolB, "fundamentals");
  const { data: growthRawB, isLoading: l8, error: e8, isNotFetched: n8, refetch: r8 } = useStockData(symbolB, "growth");
  const { data: profB, isLoading: l9, error: e9, isNotFetched: n9, refetch: r9 } = useStockData<Profitability>(symbolB, "profitability");
  const { data: marginsRawB, isLoading: l10, error: e10, isNotFetched: n10, refetch: r10 } = useStockData<MarginsData>(symbolB, "margins");
  const { data: betaB, isLoading: l11, error: e11, isNotFetched: n11, refetch: r11 } = useStockData<BetaData>(symbolB, "beta");
  const isLoading = l1 || l2 || l3 || l4 || l5 || l7 || l8 || l9 || l10 || l11;

  // A section a snapshot simply lacks comes back as a 404 (isNotFetched) and
  // stays a dash in the tables. Anything else is a load that failed.
  const failedA = (!!e1 && !n1) || (!!e2 && !n2) || (!!e3 && !n3) || (!!e4 && !n4) || (!!e5 && !n5);
  const failedB = (!!e7 && !n7) || (!!e8 && !n8) || (!!e9 && !n9) || (!!e10 && !n10) || (!!e11 && !n11);
  const failedSymbol = failedA ? symbolA : failedB ? symbolB : null;
  // Each refetch clears the shared snapshot cache, so retrying every section is
  // one fresh snapshot read per symbol.
  const retryAll = () => [r1, r2, r3, r4, r5, r7, r8, r9, r10, r11].forEach((refetch) => refetch());

  // ── Derived: latest margins ─────────────────────────────────────────────
  const marginsA = Array.isArray(marginsRawA) ? marginsRawA[marginsRawA.length - 1] : undefined;
  const marginsB = Array.isArray(marginsRawB) ? marginsRawB[marginsRawB.length - 1] : undefined;

  // ── Radar scores (absolute benchmarks — independent of comparison stock) ──
  const radarData = useMemo((): RadarDimension[] => {
    const dimensions = [
      {
        dimension: "Valuation",
        scoreA: scoreValuation(fundA?.ttmPe, fundA?.psRatio, fundA?.pbRatio),
        scoreB: scoreValuation(fundB?.ttmPe, fundB?.psRatio, fundB?.pbRatio),
      },
      {
        dimension: "Growth",
        scoreA: scoreGrowth(avgGrowth(growthRawA)),
        scoreB: scoreGrowth(avgGrowth(growthRawB)),
      },
      {
        dimension: "Profitability",
        scoreA: scoreProfitability(profA?.roe, profA?.roa, marginsA?.netMargin),
        scoreB: scoreProfitability(profB?.roe, profB?.roa, marginsB?.netMargin),
      },
      {
        dimension: "Safety",
        scoreA: scoreSafety(betaA?.beta5y),
        scoreB: scoreSafety(betaB?.beta5y),
      },
    ];
    return dimensions.filter(
      (dimension): dimension is RadarDimension =>
        dimension.scoreA !== null && dimension.scoreB !== null
    );
  }, [fundA, fundB, growthRawA, growthRawB, profA, profB, marginsA, marginsB, betaA, betaB]);

  // ── Metric table rows ──────────────────────────────────────────────────
  const valuationRows: MetricRow[] = [
    { label: "P/E (TTM)",  valueA: fmt(fundA?.ttmPe),   valueB: fmt(fundB?.ttmPe),   higherIsBetter: false },
    { label: "P/S ratio",  valueA: fmt(fundA?.psRatio),  valueB: fmt(fundB?.psRatio),  higherIsBetter: false },
    { label: "P/B ratio",  valueA: fmt(fundA?.pbRatio),  valueB: fmt(fundB?.pbRatio),  higherIsBetter: false },
    { label: "PEG ratio",  valueA: fmt(fundA?.pegRatio), valueB: fmt(fundB?.pegRatio), higherIsBetter: false },
  ];

  const growthRows: MetricRow[] = [
    {
      label: "Revenue YoY",
      valueA: fmt(findGrowthMetric(growthRawA, ["revenue", "total revenue"]), "percent"),
      valueB: fmt(findGrowthMetric(growthRawB, ["revenue", "total revenue"]), "percent"),
      higherIsBetter: true,
    },
    {
      label: "Operating income YoY",
      valueA: fmt(findGrowthMetric(growthRawA, ["operating income", "operating"]), "percent"),
      valueB: fmt(findGrowthMetric(growthRawB, ["operating income", "operating"]), "percent"),
      higherIsBetter: true,
    },
    {
      label: "Net income YoY",
      valueA: fmt(findGrowthMetric(growthRawA, ["net income", "net"]), "percent"),
      valueB: fmt(findGrowthMetric(growthRawB, ["net income", "net"]), "percent"),
      higherIsBetter: true,
    },
    {
      label: "FCF YoY",
      valueA: fmt(findGrowthMetric(growthRawA, ["free cash flow", "fcf"]), "percent"),
      valueB: fmt(findGrowthMetric(growthRawB, ["free cash flow", "fcf"]), "percent"),
      higherIsBetter: true,
    },
    {
      label: "EPS YoY",
      valueA: fmt(findGrowthMetric(growthRawA, ["eps", "earnings per share"]), "percent"),
      valueB: fmt(findGrowthMetric(growthRawB, ["eps", "earnings per share"]), "percent"),
      higherIsBetter: true,
    },
  ];

  const profitabilityRows: MetricRow[] = [
    { label: "Gross margin",  valueA: fmt(marginsA?.grossMargin, "percent"),  valueB: fmt(marginsB?.grossMargin, "percent"),  higherIsBetter: true },
    { label: "Net margin",    valueA: fmt(marginsA?.netMargin, "percent"),    valueB: fmt(marginsB?.netMargin, "percent"),    higherIsBetter: true },
    { label: "ROE",           valueA: fmt(profA?.roe, "percent"),             valueB: fmt(profB?.roe, "percent"),             higherIsBetter: true },
    { label: "ROA",           valueA: fmt(profA?.roa, "percent"),             valueB: fmt(profB?.roa, "percent"),             higherIsBetter: true },
    { label: "ROIC",          valueA: fmt(profA?.roic, "percent"),            valueB: fmt(profB?.roic, "percent"),            higherIsBetter: true },
  ];

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="invest-compare flex flex-col" style={{ rowGap: "var(--c97-sp-3)" }}>
      <div className="border border-[var(--c97-rule)] bg-[var(--c97-panel)] p-[var(--c97-sp-2)] sm:p-[var(--c97-sp-2)]">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-end" style={{ gap: "var(--c97-sp-2)" }}>
          <div className="flex flex-col" style={{ gap: "var(--c97-sp-1)" }}>
            <label htmlFor={`${selectId}-a`} className="text-2xs font-semibold uppercase tracking-[0.18em] text-[var(--c97-label)]">
              Stock A
            </label>
            <select
              id={`${selectId}-a`}
              value={symbolA}
              onChange={(e) => setSymbolA(e.target.value)}
              className="min-h-[46px] border-0 border-b-2 border-[var(--c97-accent)] bg-[var(--c97-panel)] text-sm font-semibold text-[var(--c97-accent)]" style={{ paddingInline: "var(--c97-sp-1)", paddingBlock: "var(--c97-sp-1)" }}
            >
              {SYMBOLS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            {formatSnapshotDate(asOfA) ? (
              <p className="text-2xs text-[var(--c97-label)]">Snapshot as of {formatSnapshotDate(asOfA)}</p>
            ) : null}
          </div>

          <div className="flex min-h-[46px] items-center justify-center border border-[var(--c97-rule)] bg-[var(--c97-panel)] text-xs font-semibold uppercase tracking-[0.16em] text-[var(--c97-label)]" style={{ paddingInline: "var(--c97-sp-2)" }}>
            vs
          </div>

          <div className="flex flex-col" style={{ gap: "var(--c97-sp-1)" }}>
            <label htmlFor={`${selectId}-b`} className="text-2xs font-semibold uppercase tracking-[0.18em] text-[var(--c97-label)]">
              Stock B
            </label>
            <select
              id={`${selectId}-b`}
              value={symbolB}
              onChange={(e) => setSymbolB(e.target.value)}
              className="min-h-[46px] border-0 border-b-2 border-[var(--c97-ink-2)] bg-[var(--c97-panel)] text-sm font-semibold text-[var(--c97-ink)]" style={{ paddingInline: "var(--c97-sp-1)", paddingBlock: "var(--c97-sp-1)" }}
            >
              {SYMBOLS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            {formatSnapshotDate(asOfB) ? (
              <p className="text-2xs text-[var(--c97-label)]">Snapshot as of {formatSnapshotDate(asOfB)}</p>
            ) : null}
          </div>
        </div>
        <p className="text-sm leading-6 text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-2)" }}>
          Compare valuation, growth, profitability, and price risk from each company&apos;s curated snapshot, dated under its name. Missing inputs stay out of the radar instead of being scored as average.
        </p>
      </div>

      {isLoading ? (
        <Skeleton />
      ) : failedSymbol ? (
        <ErrorState message={`Comparison data for ${failedSymbol} did not load.`} onRetry={retryAll} />
      ) : (
        <>
          <div className="border border-[var(--c97-rule)] bg-[var(--c97-panel)] p-[var(--c97-sp-2)] sm:p-[var(--c97-sp-3)]">
            <ComparisonRadarChart
              data={radarData}
              symbolA={symbolA}
              symbolB={symbolB}
            />
          </div>

          <div className="c97-columns invest-compare-tables">
            <ComparisonMetricTable
              title="Valuation"
              rows={valuationRows}
              symbolA={symbolA}
              symbolB={symbolB}
            />
            <ComparisonMetricTable
              title="Growth (YoY)"
              rows={growthRows}
              symbolA={symbolA}
              symbolB={symbolB}
            />
            <ComparisonMetricTable
              title="Profitability"
              rows={profitabilityRows}
              symbolA={symbolA}
              symbolB={symbolB}
            />
          </div>
        </>
      )}
    </div>
  );
}
