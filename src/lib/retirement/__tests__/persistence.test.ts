import { createDefaultPlan } from "../defaults";
import { decodeRetirementPlan } from "../persistence";

describe("decodeRetirementPlan", () => {
  it.each([null, [], "{}", 42])("rejects a non-plan value %p", (value) => {
    expect(decodeRetirementPlan(value)).toBeUndefined();
  });

  it("restores an empty record with independent defaults and strips unknown fields", () => {
    const first = decodeRetirementPlan({ extra: true, accounts: "corrupt" })!;
    expect(first).toEqual(createDefaultPlan());
    first.accounts[0].balance = 0;
    first.assumptions.taxRates.taxable = 1;
    expect(decodeRetirementPlan({})).toEqual(createDefaultPlan());
  });

  it("preserves an intentionally empty account list and explicit zero inputs", () => {
    expect(decodeRetirementPlan({
      accounts: [], desiredAnnualSpend: 0, otherIncome: { socialSecurityAnnual: 0 },
      assumptions: { seed: 0, withdrawalRateOverride: null },
    })).toMatchObject({
      accounts: [], desiredAnnualSpend: 0, otherIncome: { socialSecurityAnnual: 0 },
      assumptions: { seed: 0, withdrawalRateOverride: null },
    });
  });

  it("deduplicates trimmed account IDs and accepts only bounded numeric fields", () => {
    const plan = decodeRetirementPlan({
      accounts: [
        null, { id: 1 }, { id: "  " },
        { id: " a ", type: "roth", balance: 125, annualContribution: -1, contributionGrowth: 0.3 },
        { id: "a", balance: 500 },
        { id: "b", type: "unknown", balance: Infinity, employerMatch: 10, contributionGrowth: "0.1" },
      ],
    });
    expect(plan?.accounts).toEqual([
      { id: "a", type: "roth", balance: 125, annualContribution: 0, employerMatch: 0, contributionGrowth: 0.2 },
      { id: "b", type: "taxable", balance: 0, annualContribution: 0, employerMatch: 10 },
    ]);
  });

  it.each([
    [17, 18, 18, 18, 19, 20],
    [70, "bad", 65, 70, 71, 72],
    [93, 99, 140, 89, 90, 110],
  ] as const)("repairs out-of-order ages from %p, %p and %p", (currentAge, retirementAge, horizonAge, start, retire, end) => {
    expect(decodeRetirementPlan({ currentAge, retirementAge, horizonAge })).toMatchObject({
      currentAge: start, retirementAge: retire, horizonAge: end,
    });
  });

  it("keeps part-time work within retirement and preserves explicit benefit adjustments", () => {
    const plan = decodeRetirementPlan({
      retirementAge: 74,
      otherIncome: {
        partTimeStartAge: 60, partTimeEndAge: 72, socialSecurityClaimAge: 72,
        socialSecurityCola: false, pensionCola: true, pensionStartAge: 47,
      },
    });
    expect(plan?.otherIncome).toMatchObject({
      partTimeStartAge: 74, partTimeEndAge: 74, socialSecurityClaimAge: 70,
      socialSecurityCola: false, pensionCola: true, pensionStartAge: 50,
    });
  });

  it("clips one-time expenses to the plan horizon and skips malformed or repeated IDs", () => {
    const plan = decodeRetirementPlan({
      currentAge: 40, horizonAge: 85,
      lumpyExpenses: [
        null, { id: 1 }, { id: " " }, { id: "a", label: 12 },
        { id: " a ", label: "x".repeat(250), amount: -100, age: 37 },
        { id: "a", label: "Duplicate" },
        { id: "b", label: "Move", amount: 5000, age: 90 },
      ],
    });
    expect(plan?.lumpyExpenses).toEqual([
      { id: "a", label: "x".repeat(200), amount: 0, age: 40 },
      { id: "b", label: "Move", amount: 5000, age: 85 },
    ]);
  });

  it("repairs partial assumptions without losing valid overrides", () => {
    const defaults = createDefaultPlan();
    const plan = decodeRetirementPlan({
      allocation: { stocks: -5, bonds: 101, cash: "50" },
      assumptions: {
        simulations: 99, seed: 2 ** 32, successThreshold: 1, withdrawalStrategy: "unknown",
        taxRates: { traditional: 2, taxable: -0.1, roth: 0.15 }, inflation: NaN,
      },
    });
    expect(plan?.allocation).toEqual({ stocks: 0, bonds: 100, cash: defaults.allocation.cash, other: 0 });
    expect(plan?.assumptions).toEqual({
      ...defaults.assumptions, simulations: 100, seed: 0xffffffff, successThreshold: 0.99,
      taxRates: { traditional: 1, taxable: 0, roth: 0.15, hsa: 0 },
    });
  });

  it.each([[0, 0.01], [0.045, 0.045], [0.4, 0.1], [NaN, null]])(
    "bounds the rate override %p and keeps the selected strategy on reload",
    (withdrawalRateOverride, expected) => {
      const plan = decodeRetirementPlan({ assumptions: { withdrawalRateOverride, withdrawalStrategy: "guardrails" } });
      expect(plan?.assumptions).toMatchObject({ withdrawalRateOverride: expected, withdrawalStrategy: "guardrails" });
      expect(decodeRetirementPlan(JSON.parse(JSON.stringify(plan)))).toEqual(plan);
    },
  );
});
