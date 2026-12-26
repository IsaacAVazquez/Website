"use client";

import React from "react";
import type { RetirementResult, WithdrawalStrategy } from "@/lib/retirement";
import { CAPITAL_MARKET_ASSUMPTIONS, formatPercent } from "@/lib/retirement";
import type { AssetClassId } from "@/lib/retirement";

interface Props {
  result: RetirementResult;
}

/**
 * One name per strategy, for the form's select and the record below it. The two
 * parts together are wider than a phone, so the select prints the name and puts
 * the note under it, and the record prints both.
 */
export const STRATEGIES: Record<WithdrawalStrategy, { name: string; note?: string }> = {
  "fixed-real": { name: "Fixed real", note: "4%-rule style" },
  guardrails: { name: "Dynamic guardrails", note: "Guyton-Klinger" },
  "fixed-percent": { name: "Fixed % of balance" },
};

/**
 * Disclose every assumption on screen with its source + as-of date — both a UX
 * best practice and a compliance requirement (spec §6.4, §9). Values are edited
 * in the Assumptions section of the form; this is the always-visible record.
 */
export function RetirementAssumptions({ result }: Props) {
  const { assumptions, input } = result;
  const strategy = STRATEGIES[input.assumptions.withdrawalStrategy];
  const rows: { label: string; value: string }[] = [
    { label: "Expected return (from allocation)", value: formatPercent(assumptions.expectedReturn, 1) + " nominal" },
    { label: "Return volatility", value: formatPercent(assumptions.volatility, 1) },
    { label: "Inflation", value: formatPercent(assumptions.inflation, 1) },
    { label: "Healthcare inflation (pre-65)", value: formatPercent(input.assumptions.healthcareInflation, 1) },
    { label: "Withdrawal strategy", value: strategy.note ? `${strategy.name} (${strategy.note})` : strategy.name },
    { label: "Safe withdrawal rate (target #)", value: formatPercent(result.safeWithdrawalRate, 1) },
    { label: "On-track threshold", value: formatPercent(assumptions.successThreshold, 0) },
    { label: "Monte Carlo trials", value: result.monteCarlo.simulations.toLocaleString("en-US") },
    { label: "Effective tax on traditional withdrawals", value: formatPercent(input.assumptions.taxRates.traditional, 0) },
    { label: "Effective tax on taxable withdrawals", value: formatPercent(input.assumptions.taxRates.taxable, 0) },
    { label: "RMD start age (SECURE 2.0)", value: String(assumptions.rmdStartAge) },
  ];

  return (
    <section className="invest-retire-assumptions" aria-label="Assumptions used">
      <header>
        <h3>Assumptions</h3>
        <p>
          Editable in the form. Returns are derived from your allocation and the per-asset-class
          assumptions below.
        </p>
      </header>

      <dl className="invest-retire-assumption-grid">
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>

      <details className="invest-retire-cma">
        <summary>Per-asset-class capital market assumptions</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Asset class</th>
              <th scope="col">Exp. return</th>
              <th scope="col">Std dev</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(CAPITAL_MARKET_ASSUMPTIONS) as AssetClassId[]).map((id) => {
              const cma = CAPITAL_MARKET_ASSUMPTIONS[id];
              return (
                <tr key={id}>
                  <th scope="row">{cma.label}</th>
                  <td>{formatPercent(cma.expectedReturn, 1)}</td>
                  <td>{formatPercent(cma.stdDev, 1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </details>

      <p className="invest-retire-cma-source">
        Capital market assumptions: {assumptions.cmaSource} The oldest published source is dated{" "}
        {assumptions.cmaAsOf}.{" "}
        {assumptions.cmaVerified
          ? "Pinned to a dated primary source."
          : "These are illustrative, so check the latest primary source before relying on the figures."}
      </p>
    </section>
  );
}
