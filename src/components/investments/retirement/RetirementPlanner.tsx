"use client";

import { ChartColumn } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useRetirementPlan, type RetirementSeed } from "@/hooks/useRetirementPlan";
import { StorageNotice } from "@/components/StorageNotice";
import { RetirementInputs } from "./RetirementInputs";
import { RetirementVerdict } from "./RetirementVerdict";
import { RetirementProjectionChart } from "./RetirementProjectionChart";
import { RetirementLevers } from "./RetirementLevers";
import { RetirementAssumptions } from "./RetirementAssumptions";
import { RetirementDisclaimer } from "./RetirementDisclaimer";
import { RetirementScenarios } from "./RetirementScenarios";

interface Props {
  /** Current portfolio value, offered as a one-click balance seed. */
  portfolioValue?: number;
}

export function RetirementPlanner({ portfolioValue }: Props) {
  const seed: RetirementSeed = { portfolioValue };

  // The planner is the last section on the page unless ?task=retirement puts it
  // first, so the projection waits until the inputs or the results are on
  // screen. It watches those and not the whole section, because a 1440x900
  // window already shows the section's heading on load. It latches on, and a
  // browser with no IntersectionObserver runs the projection straight away. A
  // print never scrolls the planner into view, so the hook runs the projection
  // on beforeprint whatever this says.
  const layoutRef = useRef<HTMLDivElement | null>(null);
  const [onScreen, setOnScreen] = useState(
    () => typeof IntersectionObserver === "undefined",
  );

  useEffect(() => {
    const element = layoutRef.current;
    if (onScreen || !element) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setOnScreen(true);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [onScreen]);

  const controller = useRetirementPlan(seed, onScreen);
  const { result, ready, isComputing, hasError, persistenceStatus, isSampleScenario } = controller;

  return (
    <section
      id="retirement"
      className="invest-research-band invest-retire-band invest-rail-target"
      aria-label="Retirement planner"
    >
      <div className="invest-section-header">
        <h2 className="invest-section-title">Retirement planner</h2>
        <span className="invest-retire-band-tag">
          <ChartColumn size={14} aria-hidden="true" />
          {hasError ? "Monte Carlo" : `${controller.plan.assumptions.simulations.toLocaleString("en-US")} Monte Carlo scenarios`}
          {isComputing ? <span className="invest-retire-computing"> · updating…</span> : null}
        </span>
      </div>

      <p className="invest-retire-intro">
        Am I on track to retire, and what should I change? Start with six numbers for an instant
        read, then open the advanced sections to refine accounts, allocation, income, and
        assumptions.
      </p>

      <StorageNotice status={persistenceStatus} className="c97-panel c97-meta">
        Plan changes are available in this tab, but browser storage is
        unavailable, so they may not remain after you close it.
      </StorageNotice>

      <div ref={layoutRef} className="invest-retire-layout">
        <div className="invest-retire-col-inputs">
          <RetirementInputs controller={controller} result={result} portfolioValue={portfolioValue} />
        </div>

        <div className="invest-retire-col-results">
          {ready && result ? (
            <>
              <RetirementVerdict result={result} isSampleScenario={isSampleScenario} />
              <RetirementProjectionChart result={result} />
              <RetirementLevers result={result} />
            </>
          ) : hasError ? (
            <div className="invest-retire-loading" role="alert">
              The projection couldn't run with these inputs. Adjust the plan
              values, or use Reset to start over.
            </div>
          ) : (
            <div className="invest-retire-loading" role="status">
              Crunching scenarios…
            </div>
          )}
        </div>
      </div>

      {ready && <RetirementScenarios plan={controller.plan} onLoad={controller.updatePlan} />}
      {ready && result ? <RetirementAssumptions result={result} /> : null}
      {/* The educational disclaimer carries no data dependency and must stay
          present on every output state — including loading and error — per the
          compliance requirement that all projections ship with it. */}
      <RetirementDisclaimer />
    </section>
  );
}
