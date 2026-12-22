import * as React from "react";
import { RouteErrorBoundary } from "isaac-vazquez-portfolio";

const noop = () => {};

export const NamedSurface = () => (
  <RouteErrorBoundary
    error={Object.assign(new Error("Snapshot missing"), { digest: "2847193056" })}
    reset={noop}
    surfaceName="the NBA dashboard"
  />
);

export const UnnamedPage = () => (
  <RouteErrorBoundary error={new Error("Render failed")} reset={noop} />
);
