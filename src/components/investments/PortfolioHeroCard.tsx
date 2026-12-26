"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  select,
  scaleTime,
  scaleLinear,
  extent,
  min,
  max,
  area as d3Area,
  line as d3Line,
  curveMonotoneX,
  format,
  precisionRound,
  tickStep,
  timeFormat,
} from "d3";
import { usePrinting } from "@/hooks/usePrinting";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { formatShortUtcDate, parseLocalDateKey, toLocalDateKey } from "@/lib/date-formatters";
import {
  formatBalance,
  formatCurrency,
  formatPercent,
  formatSignedCurrency,
} from "@/lib/investmentFormatting";
import type { PortfolioSnapshot, PortfolioSummary as PortfolioSummaryType } from "@/types/investment";

interface Props {
  summary: PortfolioSummaryType;
  snapshots: PortfolioSnapshot[];
  isLoading: boolean;
  marketStatus: string;
  hasLiveQuotes: boolean;
  allQuotesLive: boolean;
  /** Every holding is valued at cost, so the all-time return has no price behind it. */
  allAtCost?: boolean;
}

const RANGES = [
  { label: "1W", days: 7 },
  { label: "1M", days: 30 },
  { label: "3M", days: 90 },
  { label: "1Y", days: 365 },
  { label: "ALL", days: Infinity },
] as const;

type RangeLabel = (typeof RANGES)[number]["label"];

// Short lines centred on the whole svg, so the note fits a phone-width chart.
// A point needs a current quote for every holding, so the first line says so.
const NO_POINTS_NOTE = [
  "A point is saved on a day you visit",
  "with a current quote for every holding,",
  "and the line draws once there are two.",
];
const FEW_POINTS_NOTE = ["Not enough saved points", "in this range yet."];

/** What the line shows, for the chart's accessible name. */
function describeHistory(points: PortfolioSnapshot[]): string {
  const first = points[0];
  const last = points[points.length - 1];
  const change = Math.round((last.totalValue - first.totalValue) * 100) / 100;
  const moved =
    change === 0
      ? "with no change"
      : `${change > 0 ? "up" : "down"} ${formatCurrency(Math.abs(change))} (${formatPercent((change / first.totalValue) * 100)})`;
  return `Portfolio value chart. It goes from ${formatCurrency(first.totalValue)} on ${formatShortUtcDate(first.date)} to ${formatCurrency(last.totalValue)} on ${formatShortUtcDate(last.date)}, ${moved}.`;
}

export function PortfolioHeroCard({
  summary,
  snapshots,
  isLoading,
  marketStatus,
  hasLiveQuotes,
  allQuotesLive,
  allAtCost = false,
}: Props) {
  // null = automatic: the narrowest range with at least two saved points.
  // History only records a point on days the page is visited, so a fixed 1M
  // default rendered an empty chart on arrival for sparse histories.
  const [pickedRange, setPickedRange] = useState<RangeLabel | null>(null);
  const autoRange = useMemo<RangeLabel>(() => {
    // `snapshots` is always [] until a client-only effect loads it (never
    // seeded during SSR), and every `s.date` in it was written with
    // `toLocalDateKey` in the visitor's own zone, so this cutoff has to stay
    // in that same local zone to compare correctly, it never runs against
    // real data before hydration completes, so there's nothing to mismatch.
    for (const r of RANGES) {
      if (r.days === Infinity) break;
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - r.days);
      const cutoffStr = toLocalDateKey(cutoff);
      if (snapshots.filter((s) => s.date >= cutoffStr).length >= 2) {
        return r.label;
      }
    }
    return "ALL";
  }, [snapshots]);
  const range = pickedRange ?? autoRange;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState(0);
  // About a sheet's width for a print, and the viewBox fits it to the paper.
  const width = usePrinting() ? 700 : measuredWidth;
  const shouldReduceMotion = useReducedMotion();

  const filteredSnapshots = useMemo(() => {
    // Same local-zone cutoff as autoRange above, and the same reasoning: it
    // only ever filters real (client-loaded) snapshots, so it's browser-only
    // in practice even though the memo also runs on the empty SSR pass.
    const r = RANGES.find((x) => x.label === range);
    if (!r || r.days === Infinity) return snapshots;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - r.days);
    const cutoffStr = toLocalDateKey(cutoff);
    return snapshots.filter((s) => s.date >= cutoffStr);
  }, [snapshots, range]);
  const sparseNote =
    filteredSnapshots.length >= 2 ? null : snapshots.length === 0 ? NO_POINTS_NOTE : FEW_POINTS_NOTE;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) setMeasuredWidth(e.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || width === 0) return;
    // Shorter on a phone, where the chart stacks under the balance and every
    // pixel pushes the holdings table further down.
    const HEIGHT = width < 600 ? 150 : 190;
    const MARGIN = { top: 12, right: 60, bottom: 22, left: 8 };
    const innerW = Math.max(40, width - MARGIN.left - MARGIN.right);
    const innerH = HEIGHT - MARGIN.top - MARGIN.bottom;

    select(svg).attr("viewBox", `0 0 ${width} ${HEIGHT}`).selectAll("*").remove();

    if (sparseNote) {
      const root = select(svg)
        .attr("width", width)
        .attr("height", HEIGHT)
        .append("g")
        .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);
      const note = root
        .append("text")
        .attr("y", innerH / 2 - 8 * (sparseNote.length - 1))
        .attr("text-anchor", "middle")
        .style("fill", "var(--c97-ink-2)")
        .style("font-size", "12px")
        .style("font-style", "italic");
      sparseNote.forEach((line, i) => {
        note
          .append("tspan")
          .attr("x", width / 2 - MARGIN.left)
          .attr("dy", i === 0 ? 0 : 16)
          .text(line);
      });
      return;
    }

    const data = filteredSnapshots.map((s) => ({
      date: parseLocalDateKey(s.date) ?? new Date(s.date),
      value: s.totalValue,
    }));

    const xScale = scaleTime()
      .domain(extent(data, (d) => d.date) as [Date, Date])
      .range([0, innerW]);
    const yMin = min(data, (d) => d.value) as number;
    const yMax = max(data, (d) => d.value) as number;
    // The scale covers at least 0.3% of the balance, so totals that are equal or
    // a dollar apart still get labels that differ and fit the right margin.
    const yPad = Math.max((yMax - yMin) * 0.12, yMax * 0.0015) || 1;
    const yScale = scaleLinear()
      .domain([yMin - yPad, yMax + yPad])
      .range([innerH, 0]);

    const root = select(svg)
      .attr("width", width)
      .attr("height", HEIGHT)
      .append("g")
      .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

    const defs = select(svg).append("defs");
    const fillId = `inv-hero-fill-${range}`;
    const strokeId = `inv-hero-stroke-${range}`;
    const fillGrad = defs
      .append("linearGradient")
      .attr("id", fillId)
      .attr("x1", 0)
      .attr("x2", 0)
      .attr("y1", 0)
      .attr("y2", 1);
    fillGrad.append("stop").attr("offset", "0%").style("stop-color", "var(--c97-accent)").attr("stop-opacity", 0.28);
    fillGrad.append("stop").attr("offset", "100%").style("stop-color", "var(--c97-accent)").attr("stop-opacity", 0);

    const strokeGrad = defs
      .append("linearGradient")
      .attr("id", strokeId)
      .attr("x1", 0)
      .attr("x2", 1)
      .attr("y1", 0)
      .attr("y2", 0);
    strokeGrad.append("stop").attr("offset", "0%").style("stop-color", "var(--c97-accent)");
    strokeGrad.append("stop").attr("offset", "100%").style("stop-color", "var(--c97-ink)");

    [0.25, 0.5, 0.75].forEach((p) => {
      root
        .append("line")
        .attr("x1", 0)
        .attr("x2", innerW)
        .attr("y1", innerH * p)
        .attr("y2", innerH * p)
        .style("stroke", "color-mix(in srgb, var(--c97-ink) 8%, transparent)")
        .attr("stroke-dasharray", "3 4");
    });

    const area = d3Area<(typeof data)[number]>()
      .x((d) => xScale(d.date))
      .y0(innerH)
      .y1((d) => yScale(d.value))
      .curve(curveMonotoneX);
    root.append("path").datum(data).attr("d", area).attr("fill", `url(#${fillId})`);

    const line = d3Line<(typeof data)[number]>()
      .x((d) => xScale(d.date))
      .y((d) => yScale(d.value))
      .curve(curveMonotoneX);
    root
      .append("path")
      .datum(data)
      .attr("d", line)
      .attr("fill", "none")
      .attr("stroke", `url(#${strokeId})`)
      .attr("stroke-width", 2.4)
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round");

    if (data.length <= 20) {
      root
        .selectAll("circle.inv-hero-point")
        .data(data)
        .join("circle")
        .attr("class", "inv-hero-point")
        .attr("cx", (d) => xScale(d.date))
        .attr("cy", (d) => yScale(d.value))
        .attr("r", 2.5)
        .style("fill", "var(--c97-accent)")
        .style("stroke", "var(--c97-surface)")
        .attr("stroke-width", 1);
    }

    const last = data[data.length - 1];
    const lastX = xScale(last.date);
    const lastY = yScale(last.value);
    root.append("circle").attr("cx", lastX).attr("cy", lastY).attr("r", 4).style("fill", "var(--c97-ink)");
    const pulse = root
      .append("circle")
      .attr("cx", lastX)
      .attr("cy", lastY)
      .attr("r", 6)
      .attr("fill", "none")
      .style("stroke", "var(--c97-accent)")
      .attr("stroke-opacity", 0.5);
    // Skip the looping SMIL pulse for users who prefer reduced motion; the
    // static ring above still marks the latest point. (CSS `animation:none`
    // can't reliably stop SVG SMIL <animate>, so we gate at the source.)
    if (!shouldReduceMotion) {
      pulse
        .append("animate")
        .attr("attributeName", "r")
        .attr("values", "6;14;6")
        .attr("dur", "2.4s")
        .attr("repeatCount", "indefinite");
      pulse
        .append("animate")
        .attr("attributeName", "stroke-opacity")
        .attr("values", "0.55;0;0.55")
        .attr("dur", "2.4s")
        .attr("repeatCount", "indefinite");
    }

    const yAxisG = select(svg)
      .append("g")
      .attr("transform", `translate(${width - MARGIN.right + 8},${MARGIN.top})`);
    // As many digits as the step between two ticks needs, so no label repeats.
    const [yLow, yHigh] = yScale.domain();
    const dollars = format(`$.${precisionRound(tickStep(yLow, yHigh, 4), yHigh)}~s`);
    yScale.ticks(4).forEach((v) => {
      yAxisG
        .append("text")
        .attr("x", 0)
        .attr("y", yScale(v))
        .attr("dominant-baseline", "middle")
        .style("fill", "var(--c97-ink-2)")
        .style("font", "10.5px var(--c97-font-mono)")
        .text(dollars(v).replace("G", "B"));
    });

    const xAxisG = select(svg)
      .append("g")
      .attr("transform", `translate(${MARGIN.left},${HEIGHT - 6})`);
    // The saved days themselves while there are only a few, since the scale
    // splits a day in two there and would print its date twice.
    let dateLabel = timeFormat("%b %d");
    let dates = data.length <= 5 ? data.map((d) => d.date) : xScale.ticks(5);
    // A history that reaches the same day of another year prints the year.
    if (new Set(dates.map(dateLabel)).size < dates.length) {
      dateLabel = timeFormat("%b %Y");
      dates = xScale.ticks(5);
    }
    // The mono face runs 6.4px a character at this size.
    const dateWidth = 6.5 * dateLabel(last.date).length;
    // Centred under its day, and moved in where the left edge would cut it.
    const dateX = (d: Date) => Math.max(xScale(d), dateWidth / 2 - MARGIN.left);
    // Counted back from the newest date, dropping each one that would touch the next.
    const shownDates = dates.reduceRight<Date[]>(
      (shown, d) => (shown.length > 0 && dateX(shown[0]) - dateX(d) < dateWidth + 8 ? shown : [d, ...shown]),
      [],
    );
    shownDates.forEach((d) => {
      xAxisG
        .append("text")
        .attr("x", dateX(d))
        .attr("y", 0)
        .attr("text-anchor", "middle")
        .style("fill", "var(--c97-ink-2)")
        .style("font", "10.5px var(--c97-font-mono)")
        .text(dateLabel(d));
    });
  }, [filteredSnapshots, sparseNote, width, range, shouldReduceMotion]);

  if (isLoading && snapshots.length === 0 && summary.totalValue === 0) {
    return (
      <div id="performance" className="invest-hero invest-rail-target">
        <div className="invest-hero-left">
          <span className="invest-hero-eyebrow" role="status">
            <span className="invest-hero-livedot" aria-hidden="true" />
            Fetching market quotes
          </span>
          <span className="c97-skeleton" style={{ height: 48, width: 224, maxWidth: "100%", marginBlock: "var(--c97-sp-1)" }} />
          <span className="c97-skeleton" style={{ height: 20, width: 176, maxWidth: "100%" }} />
        </div>
        <div className="invest-chart-wrap">
          <span className="c97-skeleton" style={{ height: 128, width: "75%", margin: "auto" }} />
        </div>
      </div>
    );
  }

  const balance = formatBalance(summary.totalValue);
  const dayPositive = summary.dayChange >= 0;

  return (
    <section id="performance" className="invest-hero invest-rail-target" aria-label="Portfolio total value">
      <div className="invest-hero-left">
        <span className="invest-hero-eyebrow">
          {hasLiveQuotes ? <span className="invest-hero-livedot" aria-hidden="true" /> : null}
          Total portfolio value · {marketStatus}
        </span>

        <p className="invest-hero-balance">
          <span>{balance.whole}</span>
          <span className="cents">{balance.cents}</span>
          <span className="ccy">USD</span>
        </p>

        <div className="invest-hero-delta">
          {hasLiveQuotes ? (
            <>
              <span className={`chip ${dayPositive ? "pos" : "neg"}`}>
                {formatSignedCurrency(summary.dayChange)}
              </span>
              <span className={dayPositive ? "text-[var(--c97-positive)]" : "text-[var(--c97-negative)]"}>
                {formatPercent(summary.dayChangePercent)} latest session{allQuotesLive ? "" : " · partial"}
              </span>
            </>
          ) : (
            <span className="muted">Day change unavailable</span>
          )}
          <span className="muted">·</span>
          <span className="muted">
            {allAtCost ? "— all time · needs a quote" : `${formatPercent(summary.totalGainLossPercent)} all time`}
          </span>
        </div>

        <div style={{ marginTop: "var(--c97-sp-2)" }}>
          <div className="invest-timeframe" role="group" aria-label="Performance timeframe">
            {RANGES.map((r) => (
              <button
                key={r.label}
                type="button"
                aria-pressed={range === r.label}
                onClick={() => setPickedRange(r.label)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="invest-chart-wrap" ref={containerRef}>
        <svg
          ref={svgRef}
          className="print:h-auto print:w-full"
          role="img"
          aria-label={sparseNote ? sparseNote.join(" ") : describeHistory(filteredSnapshots)}
        />
        {sparseNote ? null : (
          <div className="sr-only">
            <table>
              <caption>Saved portfolio values</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Value</th>
                </tr>
              </thead>
              <tbody>
                {filteredSnapshots.map((s) => (
                  <tr key={s.date}>
                    <th scope="row">{formatShortUtcDate(s.date)}</th>
                    <td>{formatCurrency(s.totalValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
