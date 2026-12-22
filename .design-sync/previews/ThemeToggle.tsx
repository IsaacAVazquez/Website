import * as React from "react";
import { ThemeToggle } from "isaac-vazquez-portfolio";

export const Default = () => <ThemeToggle />;

export const InHeaderRow = () => (
  <div
    data-c97-surface="ink-saffron"
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "var(--c97-sp-2)",
      maxWidth: 460,
      padding: "var(--c97-sp-1) var(--c97-sp-2)",
      background: "var(--c97-surface)",
      color: "var(--c97-ink)",
    }}
  >
    <span className="c97-kicker">Writing</span>
    <span className="c97-kicker">Dashboards</span>
    <ThemeToggle />
  </div>
);
