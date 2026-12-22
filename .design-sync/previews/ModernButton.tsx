import * as React from "react";
import { ModernButton } from "isaac-vazquez-portfolio";

export const Variants = () => (
  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--c97-sp-2)" }}>
    <ModernButton variant="primary">Run projection</ModernButton>
    <ModernButton variant="secondary">Save draft board</ModernButton>
    <ModernButton variant="outline">Compare tiers</ModernButton>
    <ModernButton variant="ghost">Dismiss</ModernButton>
    <ModernButton variant="accent">Refresh snapshot</ModernButton>
  </div>
);

export const Sizes = () => (
  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--c97-sp-2)" }}>
    <ModernButton variant="primary" size="sm">
      sm · Add pick
    </ModernButton>
    <ModernButton variant="primary" size="md">
      md · Add pick
    </ModernButton>
    <ModernButton variant="primary" size="lg">
      lg · Add pick
    </ModernButton>
  </div>
);

export const States = () => (
  <div style={{ maxWidth: 448, display: "grid", gap: "var(--c97-sp-2)" }}>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--c97-sp-2)" }}>
      <ModernButton variant="primary" disabled>
        Refreshing snapshot
      </ModernButton>
      <ModernButton variant="accent" disabled>
        Locked until kickoff
      </ModernButton>
    </div>
    <ModernButton type="submit" variant="primary" size="lg" fullWidth>
      Sign in
    </ModernButton>
  </div>
);
