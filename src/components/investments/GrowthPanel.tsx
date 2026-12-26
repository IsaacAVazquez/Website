"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { select, scaleBand, scaleLinear, max, axisBottom, axisLeft } from "d3";
import { TerminalPanel } from "./TerminalPanel";
import { useStockData } from "@/hooks/useStockData";
import { ErrorState } from "./ErrorState";

interface Props { symbol: string }

interface GrowthRecord {
  metric?: string;
  yoyGrowth?: number;
  value?: number;
  prevYearValue?: number;
  reportDate?: string;
  [key: string]: unknown;
}

// Try to pull a meaningful metric name + growth value out of whatever the API returns
function extractMetrics(raw: unknown): { label: string; growth: number }[] {
  if (!raw || typeof raw !== "object") return [];

  // Array of records
  if (Array.isArray(raw)) {
    return raw
      .map((r: GrowthRecord) => {
        const label = String(r.metric ?? r.reportDate ?? "");
        // A row with no figure is dropped rather than drawn as 0%.
        const growth = Number(r.yoyGrowth ?? r.value ?? NaN);
        return { label, growth };
      })
      .filter((r) => r.label && Number.isFinite(r.growth));
  }

  // Object of { metric: growthValue }
  return Object.entries(raw as Record<string, unknown>)
    .map(([k, v]) => ({ label: k, growth: Number(v) }))
    .filter((r) => !isNaN(r.growth));
}

function GrowthChart({ data }: { data: { label: string; growth: number }[] }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || data.length === 0) return;

    const margin = { top: 10, right: 20, bottom: 60, left: 50 };
    // The svg's own width, since its parent's takes in the panel's padding.
    const width = svgRef.current.getBoundingClientRect().width;
    const height = 200;
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    select(svgRef.current).selectAll("*").remove();

    const svg = select(svgRef.current)
      // With a viewBox the drawing scales to the sheet in print, which never remeasures it.
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("width", width)
      .attr("height", height)
      .attr("role", "img")
      .attr("aria-label", "Year-over-year growth chart");

    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = scaleBand()
      .domain(data.map((d) => d.label))
      .range([0, innerW])
      .padding(0.25);

    const maxAbs = max(data, (d) => Math.abs(d.growth)) ?? 50;
    const y = scaleLinear().domain([-maxAbs * 1.1, maxAbs * 1.1]).nice().range([innerH, 0]);

    // Zero line
    g.append("line")
      .attr("x1", 0).attr("x2", innerW)
      .attr("y1", y(0)).attr("y2", y(0))
      .attr("stroke", "var(--c97-rule)")
      .attr("stroke-width", 1);

    // Bars
    g.selectAll("rect")
      .data(data)
      .join("rect")
      .attr("x", (d) => x(d.label) ?? 0)
      .attr("y", (d) => (d.growth >= 0 ? y(d.growth) : y(0)))
      .attr("width", x.bandwidth())
      .attr("height", (d) => Math.abs(y(d.growth) - y(0)))
      .attr("fill", (d) =>
        d.growth >= 0 ? "var(--c97-positive)" : "var(--c97-negative)"
      );

    // X axis
    g.append("g")
      .attr("transform", `translate(0,${innerH})`)
      .call(axisBottom(x).tickSize(0))
      .call((ax) => ax.select(".domain").remove())
      .selectAll("text")
      .attr("fill", "var(--c97-label)")
      .attr("font-size", "10px")
      .attr("transform", "rotate(-35)")
      .attr("text-anchor", "end")
      .attr("dy", "0.5em");

    // Y axis
    g.append("g")
      .call(
        axisLeft(y)
          .tickFormat((v) => `${Number(v).toFixed(0)}%`)
          .ticks(5)
          .tickSize(-innerW)
      )
      .call((ax) => ax.select(".domain").remove())
      .selectAll("text")
      .attr("fill", "var(--c97-label)")
      .attr("font-size", "10px");

    g.selectAll(".tick line")
      .attr("stroke", "var(--c97-rule)")
      .attr("stroke-dasharray", "3,3");
  }, [data]);

  return <svg ref={svgRef} className="w-full overflow-visible print:h-auto" />;
}

export function GrowthPanel({ symbol }: Props) {
  const { data: raw, isLoading, error, isNotFetched, refetch } = useStockData(symbol, "growth");
  // The chart redraws whenever this array changes, so it changes with the data.
  const metrics = useMemo(() => extractMetrics(raw), [raw]);

  return (
    <TerminalPanel>
      <h3 className="text-sm font-semibold text-[var(--c97-ink)]" style={{ marginBottom: "var(--c97-sp-1)" }}>YoY growth</h3>

      {isLoading && (
        <div role="status" aria-busy="true">
          <span className="sr-only">Loading growth</span>
          <span className="c97-skeleton" style={{ height: 192 }} />
        </div>
      )}

      {!isLoading && (error || metrics.length === 0) && (
        <ErrorState message={error ?? "Growth data unavailable"} isNotFetched={isNotFetched} onRetry={refetch} />
      )}

      {!isLoading && metrics.length > 0 && (
        <>
          <GrowthChart data={metrics} />
          <div className="grid grid-cols-2 sm:grid-cols-3" style={{ gap: "var(--c97-sp-1)", marginTop: "var(--c97-sp-1)" }}>
            {metrics.map((m) => (
              <div key={m.label} className="text-center">
                <p className="text-xs text-[var(--c97-label)] truncate">{m.label}</p>
                <p
                  className={`text-sm font-semibold ${
                    m.growth >= 0 ? "text-[var(--c97-positive)]" : "text-[var(--c97-negative)]"
                  }`}
                >
                  {m.growth >= 0 ? "+" : ""}
                  {m.growth.toFixed(1)}%
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </TerminalPanel>
  );
}
