"use client";

import React from "react";
import type { RetirementResult, Verdict } from "@/lib/retirement";
import { formatCompactCurrency, formatPercent, formatScenarioCount } from "@/lib/retirement";
import { FIXED_PERCENT_SPEND_FLOOR } from "@/lib/retirement/defaults";

const VERDICT_COPY: Record<Verdict, { label: string; tone: string }> = {
  "on-track": { label: "On track", tone: "var(--c97-positive)" },
  good: { label: "Looking good", tone: "var(--c97-positive)" },
  fair: { label: "Fair, worth a look", tone: "var(--c97-warning)" },
  "at-risk": { label: "Needs attention", tone: "var(--c97-negative)" },
};

interface Props {
  result: RetirementResult;
  /** True while the plan is still the seeded example. See useRetirementPlan. */
  isSampleScenario?: boolean;
}

export function RetirementVerdict({ result, isSampleScenario = false }: Props) {
  const { monteCarlo, deterministic, targetNestEgg, input, verdict } = result;
  const successPct = Math.round(monteCarlo.successRate * 100);
  const copy = VERDICT_COPY[verdict];
  const meetsThreshold = monteCarlo.successRate >= input.assumptions.successThreshold;
  // Fixed-percent never runs the balance to zero; its "shortfall" is the year
  // the draw stops funding the target lifestyle, so the labels read differently.
  const isFixedPercent = input.assumptions.withdrawalStrategy === "fixed-percent";
  // Guardrails count a path as funded however many spending cuts it took, so
  // the count is about the money lasting, not the full spend.
  const isGuardrails = input.assumptions.withdrawalStrategy === "guardrails";

  const projected = monteCarlo.balanceAtRetirement.p50;
  const surplus = projected - targetNestEgg;
  const depletion = monteCarlo.medianDepletionAge;

  return (
    <section className="invest-retire-verdict" aria-label="Retirement readiness verdict">
      {/* The engine returns a full verdict for the seeded plan, so a first-time
          visitor met a red score and an age their money runs out before they
          had entered anything. Say whose numbers these are before the number,
          not after it. */}
      {isSampleScenario ? (
        <p className="invest-retire-sample-note">
          These are example figures, not yours. Change any number and this
          verdict recalculates on what you entered.
        </p>
      ) : null}

      <div className="invest-retire-verdict-head">
        <div
          className="invest-retire-gauge"
          style={
            {
              "--gauge": `${successPct}`,
              "--gauge-tone": copy.tone,
            } as React.CSSProperties
          }
          role="img"
          aria-label={`${formatScenarioCount(monteCarlo.successRate)} simulated scenarios fund retirement through age ${input.horizonAge}`}
        >
          <div className="invest-retire-gauge-inner">
            <span className="invest-retire-gauge-num">{successPct}</span>
            <span className="invest-retire-gauge-unit">/ 100</span>
          </div>
        </div>

        <div className="invest-retire-verdict-copy">
          <span className="invest-retire-verdict-badge" style={{ color: copy.tone }}>
            <span className="invest-retire-verdict-dot" style={{ background: copy.tone }} aria-hidden="true" />
            {copy.label}
          </span>
          {/* A change to the plan reads the new answer out. */}
          <p role="status" className="invest-retire-verdict-line">
            About <strong>{formatScenarioCount(monteCarlo.successRate)}</strong> simulated scenarios{" "}
            {isGuardrails
              ? "keep money in the portfolio"
              : isFixedPercent
                ? `pay at least ${formatPercent(FIXED_PERCENT_SPEND_FLOOR, 0)} of your spending every year`
                : "fund your spending"}{" "}
            through age <strong>{input.horizonAge}</strong>.
          </p>
          {isGuardrails ? (
            <p className="invest-retire-verdict-sub">
              Guardrails cut spending by 10% when withdrawals run high against the balance, and a
              scenario still counts here after those cuts, so this number measures whether the money
              lasts and leaves out how much spending it took to get there.
            </p>
          ) : null}
          <p className="invest-retire-verdict-sub">
            Your target is {formatPercent(input.assumptions.successThreshold, 0)}.{" "}
            {meetsThreshold
              ? "You're meeting it."
              : "A miss usually means a mid-course spending adjustment."}
          </p>
        </div>
      </div>

      <dl className="invest-retire-stats">
        <div>
          <dt>Projected at {input.retirementAge}</dt>
          <dd>
            {formatCompactCurrency(projected)}
            <span className="invest-retire-stat-meta">median, today&apos;s dollars</span>
          </dd>
        </div>
        <div>
          <dt>Target nest egg</dt>
          <dd>
            {formatCompactCurrency(targetNestEgg)}
            <span className="invest-retire-stat-meta">
              net spend ÷ {formatPercent(result.safeWithdrawalRate, 1)}
            </span>
          </dd>
        </div>
        <div>
          <dt>{surplus >= 0 ? "Surplus" : "Shortfall"}</dt>
          <dd style={{ color: surplus >= 0 ? "var(--c97-positive)" : "var(--c97-negative)" }}>
            {surplus >= 0 ? "+" : "−"}
            {formatCompactCurrency(Math.abs(surplus))}
            <span className="invest-retire-stat-meta">vs. target at retirement</span>
          </dd>
        </div>
        <div>
          <dt>{isFixedPercent ? "If spending dips" : "If money runs out"}</dt>
          <dd>
            {depletion ? `age ${depletion}` : isFixedPercent ? "holds" : "lasts"}
            <span className="invest-retire-stat-meta">
              {depletion
                ? "median of shortfall paths"
                : isFixedPercent
                  ? `on target to ${input.horizonAge}`
                  : `funded to ${input.horizonAge}`}
            </span>
          </dd>
        </div>
      </dl>

      {deterministic.depletionAge ? (
        <p className="invest-retire-verdict-note">
          On a single average-return path{" "}
          {isFixedPercent
            ? "spending falls below your target"
            : "the portfolio is exhausted"}{" "}
          around age {deterministic.depletionAge}. Monte Carlo (above) is the more honest read, since it
          gives a range.
        </p>
      ) : null}
    </section>
  );
}
