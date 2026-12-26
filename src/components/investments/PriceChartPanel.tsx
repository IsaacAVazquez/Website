"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  select,
  scaleTime,
  scaleLinear,
  min,
  max,
  mean,
  greatest,
  axisBottom,
  axisLeft,
  timeParse,
  area as d3Area,
  line as d3Line,
  curveMonotoneX,
  bisector,
  pointer,
} from "d3";
import { TerminalPanel } from "./TerminalPanel";
import { useStockData } from "@/hooks/useStockData";
import { formatCurrency, formatPercent } from "@/lib/investmentFormatting";
import { formatHistoryAsOf, getHistoricalPriceFreshness } from "@/lib/investmentsHistory";
import type { PriceData, StockPrice } from "@/types/investment";
import { ErrorState } from "./ErrorState";

interface Props {
  symbol: string;
  /** Average cost of the held lot, drawn as a reference line when present. */
  costBasis?: number | null;
}

type Range = "1M" | "3M" | "6M" | "1Y";

const RANGE_DAYS: Record<Range, number> = {
  "1M": 21,
  "3M": 63,
  "6M": 126,
  "1Y": 252,
};

const RANGES: Range[] = ["1M", "3M", "6M", "1Y"];

/** The ranges as the charts' spoken names say them. */
const RANGE_NAMES: Record<Range, string> = {
  "1M": "1 month",
  "3M": "3 months",
  "6M": "6 months",
  "1Y": "1 year",
};

const shareCount = new Intl.NumberFormat("en-US", {
  notation: "compact",
  compactDisplay: "long",
  maximumFractionDigits: 1,
});

const MA_WINDOW = 50;

/** Price entry enriched with a trailing moving average and day-over-day direction. */
type EnrichedPrice = StockPrice & { ma50: number | null; up: boolean };

function normalizeEntry(entry: StockPrice & { report_date?: string; symbol?: string }): StockPrice {
  return {
    date: entry.report_date ?? entry.date,
    open: entry.open,
    high: entry.high,
    low: entry.low,
    close: entry.close,
    volume: entry.volume,
  };
}

/** Rebase a close-price series so its first point reads 100, for the
 * vs-SPY overlay, where absolute dollars would put two different stocks on
 * incomparable scales. */
function indexToHundred(values: number[]): number[] {
  const base = values[0];
  if (!base) return values.map(() => 100);
  return values.map((v) => (v / base) * 100);
}

export function PriceChartPanel({ symbol, costBasis = null }: Props) {
  const {
    data: raw,
    isLoading,
    error,
    isNotFetched,
    refetch,
  } = useStockData<PriceData>(symbol, "price");
  const [range, setRange] = useState<Range>("1Y");
  const [showMA, setShowMA] = useState(true);
  const [showCostBasis, setShowCostBasis] = useState(true);
  const [vsSpy, setVsSpy] = useState(false);

  const isSpySymbol = symbol.toUpperCase() === "SPY";
  const {
    data: spyRaw,
    isLoading: spyLoading,
    isNotFetched: spyNotFetched,
  } = useStockData<PriceData>(vsSpy && !isSpySymbol ? "SPY" : null, "price");

  const priceRef = useRef<SVGSVGElement>(null);
  const volumeRef = useRef<SVGSVGElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const hasCostBasis = typeof costBasis === "number" && Number.isFinite(costBasis) && costBasis > 0;

  // Normalize, then enrich with a trailing moving average + up/down direction.
  // Both are computed over the full series so the values are correct at the
  // start of a sliced window (the MA "warms up" using data before the view).
  const allEntries: EnrichedPrice[] = React.useMemo(() => {
    if (!raw || !Array.isArray(raw)) return [];
    const normalized = (raw as (StockPrice & { report_date?: string })[]).map(normalizeEntry);
    return normalized.map((d, i) => {
      let ma50: number | null = null;
      if (i >= MA_WINDOW - 1) {
        let sum = 0;
        for (let j = i - MA_WINDOW + 1; j <= i; j++) sum += normalized[j].close;
        ma50 = sum / MA_WINDOW;
      }
      const up = i > 0 ? d.close >= normalized[i - 1].close : true;
      return { ...d, ma50, up };
    });
  }, [raw]);

  const slicedData = React.useMemo(() => {
    const days = RANGE_DAYS[range];
    return allEntries.slice(-days);
  }, [allEntries, range]);
  const latestHistoricalDate = allEntries[allEntries.length - 1]?.date;
  const historyFreshness = getHistoricalPriceFreshness(latestHistoricalDate);

  // SPY series, sliced to the same trailing window as the primary symbol so
  // both series index to 100 at the same starting point.
  const spyEntries: StockPrice[] = React.useMemo(() => {
    if (!spyRaw || !Array.isArray(spyRaw)) return [];
    return (spyRaw as (StockPrice & { report_date?: string })[]).map(normalizeEntry);
  }, [spyRaw]);
  const spySliced = React.useMemo(() => {
    const days = RANGE_DAYS[range];
    return spyEntries.slice(-days);
  }, [spyEntries, range]);

  const spyUnavailable = vsSpy && !isSpySymbol && !spyLoading && (spyNotFetched || spySliced.length < 2);
  const vsSpyActive = vsSpy && !isSpySymbol && spySliced.length >= 2 && slicedData.length >= 2;

  useEffect(() => {
    if (!priceRef.current || !volumeRef.current || slicedData.length === 0) return;

    const parseDate = timeParse("%Y-%m-%d");
    let entries = slicedData
      .map((d) => ({ ...d, parsedDate: parseDate(d.date) }))
      .filter((d): d is typeof d & { parsedDate: Date } => d.parsedDate !== null);

    if (entries.length === 0) return;

    // vs-SPY indexed overlay: both series rebase to 100 at the start of the
    // current window. Trading-day counts between two symbols are nearly
    // always identical (same exchange, same range), so aligning by trailing
    // position (rather than exact calendar date) keeps this simple while
    // staying correct in the overwhelming common case.
    let spyIndexed: number[] | null = null;
    if (vsSpyActive) {
      const parsedSpy = spySliced
        .map((d) => ({ ...d, parsedDate: parseDate(d.date) }))
        .filter((d): d is typeof d & { parsedDate: Date } => d.parsedDate !== null);
      const alignLen = Math.min(entries.length, parsedSpy.length);
      entries = entries.slice(-alignLen);
      spyIndexed = indexToHundred(parsedSpy.slice(-alignLen).map((d) => d.close));
    }

    const dates = entries.map((d) => d.parsedDate);
    const closes = vsSpyActive ? indexToHundred(entries.map((d) => d.close)) : entries.map((d) => d.close);
    const volumes = entries.map((d) => d.volume);

    // Each chart's name says what it shows. Written here, it follows the range.
    const last = entries.length - 1;
    const startDate = formatHistoryAsOf(entries[0].date);
    const endDate = formatHistoryAsOf(entries[last].date);
    const change = (series: number[]) => formatPercent((series[last] / series[0] - 1) * 100);
    const priceName = spyIndexed
      ? `${symbol} and SPY over ${RANGE_NAMES[range]}, both set to 100 on ${startDate}. On ${endDate} ${symbol} is at ${closes[last].toFixed(1)}, a change of ${change(closes)}, and SPY is at ${spyIndexed[last].toFixed(1)}, a change of ${change(spyIndexed)}.`
      : `${symbol} closing price over ${RANGE_NAMES[range]}, from ${formatCurrency(closes[0])} on ${startDate} to ${formatCurrency(closes[last])} on ${endDate}, a change of ${change(closes)}.`;
    const busiest = greatest(entries, (d) => d.volume) ?? entries[last];
    const volumeName = `${symbol} shares traded each day over ${RANGE_NAMES[range]}. The average is ${shareCount.format(mean(volumes) ?? 0)}, the most is ${shareCount.format(busiest.volume)} on ${formatHistoryAsOf(busiest.date)}, and the latest is ${shareCount.format(volumes[last])} on ${endDate}.`;

    // ── Price chart ──────────────────────────────────────────────────────────
    const pMargin = { top: 10, right: 20, bottom: 30, left: 60 };
    const pHeight = 260;
    const pWidth = priceRef.current.parentElement?.clientWidth ?? 500;
    const pInnerW = pWidth - pMargin.left - pMargin.right;
    const pInnerH = pHeight - pMargin.top - pMargin.bottom;

    const pSvg = select(priceRef.current);
    pSvg.selectAll("*").remove();
    pSvg
      // With a viewBox both drawings scale to the sheet in print, which never remeasures them.
      .attr("viewBox", `0 0 ${pWidth} ${pHeight}`)
      .attr("width", pWidth)
      .attr("height", pHeight)
      .attr("role", "img")
      .attr("aria-label", priceName);

    const pg = pSvg.append("g").attr("transform", `translate(${pMargin.left},${pMargin.top})`);

    const xScale = scaleTime()
      .domain([dates[0], dates[dates.length - 1]])
      .range([0, pInnerW]);

    // Domain spans the visible closes (or indexed values, in vs-SPY mode) and
    // the visible MA. Cost basis is deliberately excluded so a far-out-of-
    // range entry price can't squash the price line; the cost line is instead
    // clamped to the chart edge below. Neither MA nor cost basis apply in
    // vs-SPY mode, they're dollar figures, meaningless mixed with an index.
    const domainValues = [...closes];
    if (spyIndexed) domainValues.push(...spyIndexed);
    if (showMA && !vsSpyActive) {
      for (const e of entries) if (e.ma50 !== null) domainValues.push(e.ma50);
    }
    const minClose = min(domainValues) ?? 0;
    const maxClose = max(domainValues) ?? 0;
    const yScale = scaleLinear()
      .domain([minClose * 0.97, maxClose * 1.03])
      .range([pInnerH, 0]);

    // Gridlines
    pg.append("g")
      .call(axisLeft(yScale).tickSize(-pInnerW).ticks(5))
      .call((ax) => ax.select(".domain").remove())
      .call((ax) =>
        ax
          .selectAll(".tick line")
          .style("stroke", "var(--c97-rule)")
          .attr("stroke-opacity", "0.4")
      )
      .selectAll("text")
      .style("fill", "var(--c97-label)")
      .attr("font-size", "10px")
      .attr("dx", "-4px");

    // Y axis label
    pg.append("text")
      .attr("transform", "rotate(-90)")
      .attr("x", -pInnerH / 2)
      .attr("y", -48)
      .attr("text-anchor", "middle")
      .style("fill", "var(--c97-label)")
      .attr("font-size", "10px")
      .text(vsSpyActive ? "Indexed (start = 100)" : "Price (USD)");

    // SPY comparison line (muted, drawn beneath the primary series), only
    // in vs-SPY mode, both series already rebased to 100 at the window start.
    if (spyIndexed) {
      const spyLine = d3Line<number>()
        .x((_d, i) => xScale(dates[i]))
        .y((d) => yScale(d))
        .curve(curveMonotoneX);

      pg.append("path")
        .datum(spyIndexed)
        .attr("d", spyLine)
        .attr("fill", "none")
        .style("stroke", "var(--c97-ink-2)")
        .attr("stroke-width", 1.4)
        .attr("stroke-dasharray", "4,3");
    }

    // Area fill (primary series only)
    const area = d3Area<(typeof entries)[0]>()
      .x((d) => xScale(d.parsedDate))
      .y0(pInnerH)
      .y1((_d, i) => yScale(closes[i]))
      .curve(curveMonotoneX);

    pg.append("path")
      .datum(entries)
      .attr("d", area)
      .style("fill", "var(--c97-accent)")
      .attr("fill-opacity", "0.12");

    // Line
    const line = d3Line<(typeof entries)[0]>()
      .x((d) => xScale(d.parsedDate))
      .y((_d, i) => yScale(closes[i]))
      .curve(curveMonotoneX);

    pg.append("path")
      .datum(entries)
      .attr("d", line)
      .attr("fill", "none")
      .style("stroke", "var(--c97-accent)")
      .attr("stroke-width", 1.5);

    // 50-day moving average (dashed, neutral), only the points that have a
    // warmed-up average are drawn. Not shown in vs-SPY (indexed) mode.
    if (showMA && !vsSpyActive) {
      const maLine = d3Line<(typeof entries)[0]>()
        .defined((d) => d.ma50 !== null)
        .x((d) => xScale(d.parsedDate))
        .y((d) => yScale(d.ma50 as number))
        .curve(curveMonotoneX);

      pg.append("path")
        .datum(entries)
        .attr("d", maLine)
        .attr("fill", "none")
        .style("stroke", "var(--c97-ink-2)")
        .attr("stroke-width", 1.25)
        .attr("stroke-dasharray", "5,4")
        .attr("opacity", 0.85);
    }

    // Cost-basis reference line (dashed green) with a mono price label. The y
    // position is clamped to the plot so an out-of-range entry pins to the edge
    // (signaling "cost sits above/below this window") instead of being clipped.
    // Not shown in vs-SPY (indexed) mode.
    if (showCostBasis && hasCostBasis && !vsSpyActive) {
      const cy = Math.max(0, Math.min(pInnerH, yScale(costBasis as number)));
      pg.append("line")
        .attr("x1", 0)
        .attr("x2", pInnerW)
        .attr("y1", cy)
        .attr("y2", cy)
        .style("stroke", "var(--c97-positive)")
        .attr("stroke-width", 1.25)
        .attr("stroke-dasharray", "2,3");
      pg.append("text")
        .attr("x", pInnerW)
        .attr("y", cy - 4)
        .attr("text-anchor", "end")
        .style("fill", "var(--c97-positive)")
        .attr("font-size", "9px")
        .attr("font-family", "var(--c97-font-mono)")
        .text(`Cost $${(costBasis as number).toFixed(2)}`);
    }

    // X axis
    pg.append("g")
      .attr("transform", `translate(0,${pInnerH})`)
      .call(axisBottom(xScale).ticks(5))
      .call((ax) => ax.select(".domain").remove())
      .selectAll("text")
      .style("fill", "var(--c97-label)")
      .attr("font-size", "10px");

    // Hairline + tooltip on hover
    const hairline = pg
      .append("line")
      .style("stroke", "var(--c97-label)")
      .attr("stroke-dasharray", "3,3")
      .attr("y1", 0)
      .attr("y2", pInnerH)
      .attr("opacity", 0);

    const bisectDate = bisector<(typeof entries)[0], Date>((d) => d.parsedDate).left;

    pg.append("rect")
      .attr("width", pInnerW)
      .attr("height", pInnerH)
      .attr("fill", "none")
      .attr("pointer-events", "all")
      .on("mousemove", function (event) {
        if (!tooltipRef.current || !priceRef.current) return;
        const [mx] = pointer(event);
        const hovered = xScale.invert(mx);
        const idx = Math.max(
          0,
          Math.min(entries.length - 1, bisectDate(entries, hovered, 1) - 1)
        );
        const pt = entries[idx];
        if (!pt) return;

        hairline.attr("x1", xScale(pt.parsedDate)).attr("x2", xScale(pt.parsedDate)).attr("opacity", 1);

        const parent = priceRef.current.parentElement;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        const tooltip = tooltipRef.current;
        tooltip.style.top = `${event.clientY - rect.top - 40}px`;
        tooltip.style.display = "block";
        // Text nodes, not markup. The symbol and the date are data, and
        // innerHTML would run anything that reached it through them.
        const dateLabel = document.createElement("span");
        dateLabel.className = "font-medium";
        dateLabel.textContent = pt.date;
        const lines = vsSpyActive
          ? [
              `${symbol.toUpperCase()}: ${closes[idx].toFixed(1)}`,
              ...(spyIndexed ? [`SPY: ${spyIndexed[idx].toFixed(1)}`] : []),
            ]
          : [`Close: $${pt.close.toFixed(2)}`];
        tooltip.replaceChildren(
          dateLabel,
          ...lines.flatMap((line) => [document.createElement("br"), document.createTextNode(line)]),
        );
        // Set once the box is filled, since its width decides where it has to stop.
        tooltip.style.left = `${Math.min(event.clientX - rect.left + 12, parent.clientWidth - tooltip.offsetWidth)}px`;
      })
      .on("mouseleave", function () {
        hairline.attr("opacity", 0);
        if (tooltipRef.current) tooltipRef.current.style.display = "none";
      });

    // ── Volume chart ─────────────────────────────────────────────────────────
    const vMargin = { top: 5, right: 20, bottom: 40, left: 60 };
    const vHeight = 80;
    const vWidth = pWidth;
    const vInnerW = vWidth - vMargin.left - vMargin.right;
    const vInnerH = vHeight - vMargin.top - vMargin.bottom;

    const vSvg = select(volumeRef.current);
    vSvg.selectAll("*").remove();
    vSvg.attr("viewBox", `0 0 ${vWidth} ${vHeight}`).attr("width", vWidth).attr("height", vHeight).attr("role", "img").attr("aria-label", volumeName);

    const vg = vSvg.append("g").attr("transform", `translate(${vMargin.left},${vMargin.top})`);

    const vxScale = scaleTime()
      .domain([dates[0], dates[dates.length - 1]])
      .range([0, vInnerW]);

    const vyScale = scaleLinear()
      .domain([0, max(volumes) ?? 0])
      .range([vInnerH, 0]);

    const barWidth = Math.max(1, vInnerW / entries.length - 0.5);

    vg.selectAll("rect")
      .data(entries)
      .join("rect")
      .attr("x", (d) => vxScale(d.parsedDate) - barWidth / 2)
      .attr("y", (d) => vyScale(d.volume))
      .attr("width", barWidth)
      .attr("height", (d) => vInnerH - vyScale(d.volume))
      .attr("fill", (d) => (d.up ? "var(--c97-positive)" : "var(--c97-negative)"))
      .attr("opacity", "0.45");

    // X axis on volume chart
    vg.append("g")
      .attr("transform", `translate(0,${vInnerH})`)
      .call(axisBottom(vxScale).ticks(5))
      .call((ax) => ax.select(".domain").remove())
      .selectAll("text")
      .style("fill", "var(--c97-label)")
      .attr("font-size", "10px");

    // Volume label
    vg.append("text")
      .attr("transform", "rotate(-90)")
      .attr("x", -vInnerH / 2)
      .attr("y", -48)
      .attr("text-anchor", "middle")
      .style("fill", "var(--c97-label)")
      .attr("font-size", "9px")
      .text("Volume");
  }, [slicedData, range, symbol, showMA, showCostBasis, hasCostBasis, costBasis, vsSpyActive, spySliced]);

  const isError = !isLoading && (!!error || (raw && !Array.isArray(raw)));
  const isEmpty = !isLoading && !error && slicedData.length === 0;

  return (
    <TerminalPanel ariaLabel="Price chart">
      <div className="flex flex-wrap items-center justify-between" style={{ gap: "var(--c97-sp-1)", marginBottom: "var(--c97-sp-2)" }}>
        <div>
          <h3 className="text-sm font-semibold text-[var(--c97-ink)]">Price history</h3>
          <p className="text-xs text-[var(--c97-label)]" style={{ marginTop: "var(--c97-sp-0)" }}>
            Trend and volume from the curated research snapshot.
          </p>
          <p className="text-xs text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-1)" }}>
            Historical series through {formatHistoryAsOf(latestHistoricalDate)}. The latest market quote, when available, appears in the research header.
          </p>
          {historyFreshness.isStale ? (
            <p className="text-xs font-medium text-[var(--c97-warning)]" style={{ marginTop: "var(--c97-sp-0)" }}>
              Historical chart data ends {historyFreshness.lagDays} days before today.
            </p>
          ) : null}
          {spyUnavailable ? (
            <p className="text-xs text-[var(--c97-warning)]" style={{ marginTop: "var(--c97-sp-0)" }}>
              SPY comparison data isn&apos;t in this data build yet, so the chart shows absolute price instead.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center" style={{ gap: "var(--c97-sp-1)" }}>
          <div className="flex flex-wrap" style={{ gap: "var(--c97-sp-1)" }} role="group" aria-label="Chart overlays">
            {!vsSpy ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowMA((v) => !v)}
                  aria-pressed={showMA}
                  style={{ gap: "var(--c97-sp-1)", paddingInline: "var(--c97-sp-2)", paddingBlock: "var(--c97-sp-1)" }}
                  className={`inline-flex min-h-[44px] items-center text-xs font-semibold transition ${
                    showMA
                      ? "border border-[var(--c97-ink-2)] bg-[var(--c97-panel)] text-[var(--c97-ink)]"
                      : "border border-[var(--c97-rule)] text-[var(--c97-label)] hover:bg-[var(--c97-panel)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-0 w-4 border-t-[1.5px] border-dashed"
                    style={{ borderColor: "var(--c97-ink-2)" }}
                  />
                  50-day MA
                </button>
                {hasCostBasis ? (
                  <button
                    type="button"
                    onClick={() => setShowCostBasis((v) => !v)}
                    aria-pressed={showCostBasis}
                    style={{ gap: "var(--c97-sp-1)", paddingInline: "var(--c97-sp-2)", paddingBlock: "var(--c97-sp-1)" }}
                    className={`inline-flex min-h-[44px] items-center text-xs font-semibold transition ${
                      showCostBasis
                        ? "border border-[color-mix(in_srgb,var(--c97-positive)_45%,var(--c97-rule))] bg-[color-mix(in_srgb,var(--c97-positive)_10%,var(--c97-panel))] text-[var(--c97-ink)]"
                        : "border border-[var(--c97-rule)] text-[var(--c97-label)] hover:bg-[var(--c97-panel)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-0 w-4 border-t-[1.5px] border-dashed"
                      style={{ borderColor: "var(--c97-positive)" }}
                    />
                    Cost basis
                  </button>
                ) : null}
              </>
            ) : null}
            {!isSpySymbol ? (
              <button
                type="button"
                onClick={() => setVsSpy((v) => !v)}
                aria-pressed={vsSpy}
                style={{ gap: "var(--c97-sp-1)", paddingInline: "var(--c97-sp-2)", paddingBlock: "var(--c97-sp-1)" }}
                className={`inline-flex min-h-[44px] items-center text-xs font-semibold transition ${
                  vsSpy
                    ? "border border-[var(--c97-ink-2)] bg-[var(--c97-panel)] text-[var(--c97-ink)]"
                    : "border border-[var(--c97-rule)] text-[var(--c97-label)] hover:bg-[var(--c97-panel)]"
                }`}
              >
                {/* The key to SPY's dashed line, shown while that line is drawn. */}
                {vsSpyActive ? (
                  <span
                    aria-hidden="true"
                    className="inline-block h-0 w-4 border-t-[1.5px] border-dashed"
                    style={{ borderColor: "var(--c97-ink-2)" }}
                  />
                ) : null}
                vs SPY
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap" style={{ gap: "var(--c97-sp-1)" }} role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={range === r}
                onClick={() => setRange(r)}
                style={{ paddingInline: "var(--c97-sp-2)", paddingBlock: "var(--c97-sp-1)" }}
                className={`min-h-[44px] min-w-[44px] text-xs font-semibold transition ${
                  range === r
                    ? "bg-[var(--c97-accent)] text-[var(--c97-surface)] "
                    : "border border-[var(--c97-rule)] text-[var(--c97-ink-2)] hover:bg-[var(--c97-panel)] hover:text-[var(--c97-ink)]"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading && (
        <div className="flex flex-col" style={{ rowGap: "var(--c97-sp-1)" }} role="status" aria-busy="true">
          <span className="sr-only">Loading price history</span>
          <span className="c97-skeleton" style={{ height: 260 }} />
          <span className="c97-skeleton" style={{ height: 80 }} />
        </div>
      )}

      {(isError || isEmpty) && !isLoading && (
        <ErrorState message={error ?? "Price data unavailable"} isNotFetched={isNotFetched || (isEmpty && !isError)} onRetry={refetch} />
      )}

      {!isLoading && slicedData.length > 0 && (
        <div className="relative">
          <svg ref={priceRef} className="w-full print:h-auto" />
          <svg ref={volumeRef} className="w-full print:h-auto" style={{ marginTop: "var(--c97-sp-1)" }} />
          <div
            ref={tooltipRef}
            className="absolute pointer-events-none hidden bg-[var(--c97-panel)] border border-[var(--c97-rule)] text-xs text-[var(--c97-ink)] whitespace-nowrap" style={{ zIndex: "calc(var(--c97-z-sheet) + 1)", paddingInline: "var(--c97-sp-1)", paddingBlock: "var(--c97-sp-0)" }}
          />
        </div>
      )}
    </TerminalPanel>
  );
}
