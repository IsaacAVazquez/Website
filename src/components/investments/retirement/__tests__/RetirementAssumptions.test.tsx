import { render, screen, within } from "@testing-library/react";
import { CAPITAL_MARKET_ASSUMPTIONS, createDefaultPlan, projectCore, type WithdrawalStrategy } from "@/lib/retirement";
import { RetirementAssumptions } from "../RetirementAssumptions";

function resultFor(withdrawalStrategy: WithdrawalStrategy = "fixed-real") {
  const plan = createDefaultPlan();
  Object.assign(plan.assumptions, { simulations: 1, withdrawalStrategy });
  return { ...projectCore(plan, 2026), levers: [] };
}

describe("RetirementAssumptions", () => {
  it("names each row of the asset class table", () => {
    render(<RetirementAssumptions result={resultFor()} />);
    const rows = within(screen.getByRole("table")).getAllByRole("rowheader");
    expect(rows.map((cell) => cell.textContent)).toEqual(
      Object.values(CAPITAL_MARKET_ASSUMPTIONS).map((cma) => cma.label),
    );
  });

  it.each([
    ["fixed-real", "Fixed real (4%-rule style)"],
    ["guardrails", "Dynamic guardrails (Guyton-Klinger)"],
    ["fixed-percent", "Fixed % of balance"],
  ] as const)("records the %s strategy under its full name", (strategy, name) => {
    render(<RetirementAssumptions result={resultFor(strategy)} />);
    expect(screen.getByText("Withdrawal strategy").nextElementSibling).toHaveTextContent(name);
  });
});
