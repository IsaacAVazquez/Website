"use client";

import { Boxes, Cloud, PanelsTopLeft, Terminal } from "lucide-react";
import {
  AI_DEV_TOOL_CATEGORY_LABELS,
  AI_DEV_TOOL_PRICING_LABELS,
  type AiDevTool,
  type AiDevToolCategory,
} from "./ai-dev-tools-data";
import { surfaceMap, type SurfaceMapRow } from "./surface-map";
import "./ai-dev-tools.css";

interface ToolCategoryIconProps {
  category: AiDevToolCategory;
  className?: string;
}

function ToolCategoryIcon({ category, className = "h-4 w-4" }: ToolCategoryIconProps) {
  switch (category) {
    case "cloud-agent":
      return <Cloud aria-hidden="true" className={className} />;
    case "terminal-agent":
      return <Terminal aria-hidden="true" className={className} />;
    case "review-ci":
      return <Boxes aria-hidden="true" className={className} />;
    case "ide":
    case "editor-extension":
    case "enterprise-platform":
    default:
      return <PanelsTopLeft aria-hidden="true" className={className} />;
  }
}

function categoryLabel(category: string): string {
  return category in AI_DEV_TOOL_CATEGORY_LABELS
    ? AI_DEV_TOOL_CATEGORY_LABELS[category as AiDevToolCategory]
    : category;
}

function pricingLabel(pricing: string): string {
  return pricing in AI_DEV_TOOL_PRICING_LABELS
    ? AI_DEV_TOOL_PRICING_LABELS[pricing as keyof typeof AI_DEV_TOOL_PRICING_LABELS]
    : pricing;
}

interface SurfaceMapProps {
  tools: AiDevTool[];
  categories: string[];
  pricing: string[];
  selectedToolId: string | null;
  onSelect: (toolId: string) => void;
  /** The two-axis grid for a wide screen, or the stacked list for a phone. */
  layout: "grid" | "list";
}

function Plate({
  tool,
  isSelected,
  onSelect,
}: {
  tool: AiDevTool;
  isSelected: boolean;
  onSelect: (toolId: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(tool.id)}
      aria-pressed={isSelected}
      className="adt-surface-map-plate"
    >
      <ToolCategoryIcon category={tool.category} className="h-3.5 w-3.5 shrink-0" />
      {tool.name}
    </button>
  );
}

/**
 * The directory's Map view. Every tool sits at the intersection of what it is
 * (category, down the side) and what it costs (pricing model, across the
 * top), so the shape of the market reads before a single filter is touched.
 * A plate opens the same detail drawer the directory list uses.
 *
 * Two layouts share one data model: a CSS grid for anything wide enough to
 * show both axes at once, and a stacked list, grouped by category then
 * pricing, for a 390px phone. The client mounts one of them, chosen by the
 * window's width, so each tool has one plate on the page.
 */
export function SurfaceMap({ tools, categories, pricing, selectedToolId, onSelect, layout }: SurfaceMapProps) {
  const rows = surfaceMap(tools, categories, pricing);
  if (rows.length === 0) return null;
  const colKeys = rows[0].cells.map((cell) => cell.pricing);
  const plate = (tool: AiDevTool) => (
    <Plate key={tool.id} tool={tool} isSelected={tool.id === selectedToolId} onSelect={onSelect} />
  );

  return (
    // The map prints straight on the route's paper with hairline rules.
    <>
      {layout === "grid" ? (
        <div
          role="table"
          aria-label="AI dev tools by category and pricing model"
          className="adt-surface-map"
          style={{ "--adt-surface-map-cols": colKeys.length } as React.CSSProperties}
        >
          <div role="row" className="adt-surface-map-row">
            <span role="columnheader" aria-hidden="true" />
            {colKeys.map((pricingKey) => (
              <span key={pricingKey} role="columnheader" className="c97-kicker adt-surface-map-col-header">
                {pricingLabel(pricingKey)}
              </span>
            ))}
          </div>
          {rows.map((row) => (
            <div key={row.category} role="row" className="adt-surface-map-row">
              <span role="rowheader" className="adt-surface-map-row-header">
                {categoryLabel(row.category)}
              </span>
              {row.cells.map((cell) => (
                <div key={cell.pricing} role="cell" className="adt-surface-map-cell">
                  {cell.tools.map(plate)}
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <dl className="adt-surface-map-list">
          {rows.map((row: SurfaceMapRow) => {
            const cellsWithTools = row.cells.filter((cell) => cell.tools.length > 0);
            if (cellsWithTools.length === 0) return null;
            return (
              <div key={row.category} className="adt-surface-map-list-group">
                <dt className="adt-surface-map-list-title">{categoryLabel(row.category)}</dt>
                {cellsWithTools.map((cell) => (
                  <dd key={cell.pricing} className="adt-surface-map-list-cell">
                    <span className="c97-kicker">{pricingLabel(cell.pricing)}</span>
                    <div className="adt-surface-map-list-plates">{cell.tools.map(plate)}</div>
                  </dd>
                ))}
              </div>
            );
          })}
        </dl>
      )}
    </>
  );
}
