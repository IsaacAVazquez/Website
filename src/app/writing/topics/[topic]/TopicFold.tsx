"use client";

import type { ReactNode } from "react";
import { useAddressFilters } from "@/hooks/useAddressFilters";

const NO_DEFAULTS = {};

/** The articles past the first page. The address says when they are open, so Back returns to the whole list. */
export function TopicFold({ count, children }: { count: number; children: ReactNode }) {
  const { params, change, watcher } = useAddressFilters(NO_DEFAULTS);

  return (
    <details
      className="c97-disclosure"
      style={{ marginTop: "var(--c97-sp-3)" }}
      open={params.get("archive") === "all"}
      onToggle={(event) => change({ archive: event.currentTarget.open ? "all" : null })}
    >
      {/*
        The native marker is hidden so the label can say what the control
        will do next; the summary's own text flips on open through the
        two spans below.
      */}
      <summary className="c97-microlink">
        <span data-when="closed">
          Show the other {count} articles
        </span>
        <span data-when="open">
          Hide the other {count} articles
        </span>
      </summary>
      <div style={{ marginTop: "var(--c97-sp-3)" }}>
        {children}
        {watcher}
      </div>
    </details>
  );
}
