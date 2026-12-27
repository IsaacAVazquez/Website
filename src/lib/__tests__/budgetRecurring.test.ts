import {
  calculateBudgetSummary,
  copyBudgetPlan,
  createBudgetMonth,
  isBudgetPlanEmpty,
  parseBudgetMonths,
  recordRecurringExpenses,
} from "@/lib/budgetPlanner";
import type { BudgetMonth } from "@/types/budget";

const previous: BudgetMonth = {
  monthKey: "2026-10", income: 3000, savingsTarget: 300,
  categories: [
    { id: "food", name: "Food", budgetedAmount: 400, carryForward: true },
    { id: "fun", name: "Fun", budgetedAmount: 100, carryForward: true },
  ],
  expenses: [
    { id: "a", categoryId: "food", amount: 250, date: "2026-10-03", note: "" },
    { id: "b", categoryId: "fun", amount: 140, date: "2026-10-04", note: "" },
  ],
  recurringExpenses: [{ id: "bill", categoryId: "food", amount: 25, day: 31, note: "Delivery" }],
};

it("copies allocations and only positive selected balances without copying expenses", () => {
  const next = copyBudgetPlan(previous, "2026-11");
  expect(next.expenses).toEqual([]);
  expect(next.categories[0]).toMatchObject({ budgetedAmount: 400, carriedAmount: 150 });
  expect(next.categories[1].carriedAmount).toBe(0);
  const summary = calculateBudgetSummary(next);
  expect(summary.availableToBudget).toBe(2850);
  expect(summary.budgetedTotal).toBe(650);
  expect(summary.categorySummaries.find(c => c.id === "food")?.remaining).toBe(550);
});

it("records each recurring bill once and clamps its date to the month's last day", () => {
  const month = copyBudgetPlan(previous, "2026-02");
  const recorded = recordRecurringExpenses(month);
  expect(recorded.expenses).toHaveLength(1);
  expect(recorded.expenses[0]).toMatchObject({ recurringId: "bill", amount: 25, date: "2026-02-28" });
  expect(recordRecurringExpenses(recorded).expenses).toHaveLength(1);
});

it("restores old months and validates new stored fields", () => {
  const restored = parseBudgetMonths(JSON.stringify({ "2026-10": {
    ...previous,
    categories: [{ id: "food", name: "Food", budgetedAmount: 400, carryForward: "true", carriedAmount: -40 }],
    recurringExpenses: [{ id: "bad", categoryId: "missing", amount: 20, day: 1 }],
  } }))["2026-10"];
  expect(restored.categories[0]).toMatchObject({ carryForward: false, carriedAmount: 0 });
  expect(restored.recurringExpenses).toEqual([]);
});

describe("restoring recurring bills", () => {
  const bill = { id: "rent", categoryId: "food", amount: 12.345, day: 31, note: "  Weekly  " };

  function restore(bills: unknown[]) {
    const stored = { ...previous, recurringExpenses: bills };
    return parseBudgetMonths(JSON.stringify({ [stored.monthKey]: stored }))[stored.monthKey];
  }

  it.each([
    { id: "" }, { categoryId: null }, { day: 0 }, { day: 32 },
    { day: 1.5 }, { day: "1" }, { amount: 0 }, { amount: -1 }, { amount: "12" },
  ])("skips invalid bill fields %j without losing other bills", (invalid) => {
    const month = restore([null, { ...bill, ...invalid }, bill]);
    expect(month.recurringExpenses).toEqual([{ ...bill, amount: 12.35, note: "Weekly" }]);
    expect(month.expenses).toEqual(previous.expenses);
  });

  it("limits the number of valid bills after filtering and bounds restored text", () => {
    const bills = Array.from({ length: 101 }, (_, index) => ({
      ...bill, id: String(index) + "x".repeat(110), note: "n".repeat(150),
    }));
    const restored = restore([null, ...bills]).recurringExpenses!;
    expect(restored).toHaveLength(100);
    expect(restored[99].id).toBe(bills[99].id.slice(0, 100));
    expect(restored[99].note).toHaveLength(140);
  });

  it("records one leap-day expense per bill even after a reload and a second recording", () => {
    const month = copyBudgetPlan(restore([bill, bill]), "2024-02");
    const recorded = recordRecurringExpenses(month);
    expect(recorded.expenses).toMatchObject([{ date: "2024-02-29", amount: 12.35, recurringId: "rent" }]);
    const restored = parseBudgetMonths(JSON.stringify({ "2024-02": recorded }))["2024-02"];
    expect(recordRecurringExpenses(restored).expenses).toEqual(recorded.expenses);
    expect(month.expenses).toEqual([]);
  });

  it("skips removed categories and leaves a month with an invalid key alone", () => {
    const month = copyBudgetPlan(previous, "2026-11");
    expect(recordRecurringExpenses({ ...month, categories: [] }).expenses).toEqual([]);
    const invalid = { ...month, monthKey: "2026-13" };
    expect(recordRecurringExpenses(invalid)).toEqual(invalid);
  });

  it("recognizes plans containing only a carried balance or a recurring bill", () => {
    const empty = createBudgetMonth("2026-11");
    expect(isBudgetPlanEmpty(empty)).toBe(true);
    const category = { ...empty.categories[0], carriedAmount: 1 };
    expect(isBudgetPlanEmpty({ ...empty, categories: [category] })).toBe(false);
    const recurringExpenses = [{ ...bill, categoryId: category.id }];
    expect(isBudgetPlanEmpty({ ...empty, recurringExpenses })).toBe(false);
  });
});
