import {
  buildBudgetCsv,
  calculateBudgetSummary,
  createBudgetExpense,
  createBudgetMonth,
  ensureBudgetMonth,
  formatBudgetMonthLabel,
  getAdjacentBudgetMonthKey,
  getBudgetMonthLastDate,
  getCurrentBudgetMonthKey,
  getDefaultExpenseDate,
  isDateInBudgetMonth,
  parseBudgetMonths,
} from "@/lib/budgetPlanner";
import type { BudgetMonth } from "@/types/budget";
import { formulaCells } from "./fixtures/spreadsheetCells";

describe("budgetPlanner helpers", () => {
  it("computes totals, remaining budget, and category rollups", () => {
    const month: BudgetMonth = {
      monthKey: "2026-04",
      income: 6200,
      savingsTarget: 1200,
      categories: [
        { id: "housing", name: "Housing", budgetedAmount: 1800 },
        { id: "groceries", name: "Groceries", budgetedAmount: 500 },
        { id: "fun", name: "Fun", budgetedAmount: 300 },
      ],
      expenses: [
        { id: "rent", categoryId: "housing", amount: 1800, date: "2026-04-01", note: "Rent" },
        {
          id: "market-1",
          categoryId: "groceries",
          amount: 125.35,
          date: "2026-04-05",
          note: "Groceries",
        },
        {
          id: "market-2",
          categoryId: "groceries",
          amount: 74.65,
          date: "2026-04-18",
          note: "Restock",
        },
      ],
    };

    const summary = calculateBudgetSummary(month);

    expect(summary.availableToBudget).toBe(5000);
    expect(summary.budgetedTotal).toBe(2600);
    expect(summary.remainingToBudget).toBe(2400);
    expect(summary.spentTotal).toBe(2000);
    expect(summary.remainingToSpend).toBe(3000);

    const groceries = summary.categorySummaries.find((category) => category.id === "groceries");
    expect(groceries).toMatchObject({
      spent: 200,
      remaining: 300,
      overBudget: false,
      expenseCount: 2,
    });
    expect(summary.expenseEntries[0]).toMatchObject({
      note: "Restock",
      categoryName: "Groceries",
      amount: 74.65,
    });
  });

  it("flags over-budget categories and seeds missing months from storage", () => {
    const stored = JSON.stringify({
      "2026-04": {
        monthKey: "2026-04",
        income: 4000,
        savingsTarget: 500,
        categories: [
          { id: "travel", name: "Travel", budgetedAmount: 200 },
        ],
        expenses: [
          { id: "flight", categoryId: "travel", amount: 450, date: "2026-04-22", note: "Flight" },
        ],
      },
      broken: {
        nope: true,
      },
    });

    const months = ensureBudgetMonth(parseBudgetMonths(stored), "2026-05");
    const aprilSummary = calculateBudgetSummary(months["2026-04"]);

    expect(aprilSummary.categorySummaries[0]).toMatchObject({
      id: "travel",
      spent: 450,
      remaining: -250,
      overBudget: true,
    });
    expect(months["2026-05"]).toBeDefined();
    expect(months["2026-05"].categories.length).toBeGreaterThan(1);
  });

  it("preserves an empty category list while repairing missing or malformed lists", () => {
    const months = parseBudgetMonths(JSON.stringify({
      "2026-04": { categories: [] },
      "2026-05": {},
      "2026-06": { categories: "invalid" },
      "2026-07": { categories: [null] },
    }));

    expect(months["2026-04"].categories).toEqual([]);
    for (const monthKey of ["2026-05", "2026-06", "2026-07"]) {
      expect(months[monthKey].categories.map((category) => category.name)).toContain("Housing");
    }
  });
});

// The "current month" and "default expense day" are the visitor's own, read
// from the runtime's calendar. These build each instant from local parts, so
// they hold in any zone, and a helper that pinned Pacific time would fail
// them in every zone east of it.
describe("expense notes", () => {
  it("saves a long note at the length a reload keeps", () => {
    const expense = createBudgetExpense({ categoryId: "c", amount: 5, date: "2026-04-02", note: "n".repeat(200) });
    const stored = { "2026-04": { ...createBudgetMonth("2026-04"), expenses: [expense] } };
    const reloaded = parseBudgetMonths(JSON.stringify(stored));
    expect(expense.note).toHaveLength(140);
    expect(reloaded["2026-04"].expenses[0].note).toBe(expense.note);
  });
});

describe("CSV export", () => {
  it("quotes commas, quotes, and line breaks, and ends on the totals block", () => {
    const month: BudgetMonth = {
      monthKey: "2026-04",
      income: 5000,
      savingsTarget: 500,
      categories: [{ id: "food", name: "Food, drink", budgetedAmount: 600, carriedAmount: 40 }],
      expenses: [
        { id: "a", categoryId: "food", amount: 12.5, date: "2026-04-02", note: 'Said "hi"\nthen left' },
        { id: "b", categoryId: "food", amount: 30, date: "2026-04-03", note: "Market" },
      ],
    };

    expect(buildBudgetCsv(month, calculateBudgetSummary(month))).toBe(
      [
        "\uFEFFdate,category,note,amount",
        '2026-04-03,"Food, drink",Market,30',
        '2026-04-02,"Food, drink","Said ""hi""\nthen left",12.5',
        "",
        "summary,amount",
        "Income,5000",
        "Carried in,40",
        "Budgeted,640",
        "Spent,42.5",
        "Remaining to spend,4497.5",
        "Savings target,500",
      ].join("\r\n")
    );
  });

  it("guards a formula in a note and keeps a negative total numeric", () => {
    const month: BudgetMonth = {
      monthKey: "2026-04",
      income: 10,
      savingsTarget: 0,
      categories: [{ id: "food", name: "=Food", budgetedAmount: 0 }],
      expenses: [{ id: "a", categoryId: "food", amount: 30, date: "2026-04-02", note: "Lunch;=1+1" }],
    };
    const csv = buildBudgetCsv(month, calculateBudgetSummary(month));

    expect(formulaCells(csv)).toEqual([]);
    expect(csv).toContain("Remaining to spend,-20\r\n");
  });
});

describe("budget month and day", () => {
  it("resolves the current month key from the runtime's own calendar", () => {
    expect(getCurrentBudgetMonthKey(new Date(2026, 9, 1, 0, 30))).toBe("2026-10");
    expect(getCurrentBudgetMonthKey(new Date(2026, 8, 30, 23, 30))).toBe("2026-09");
  });

  it("defaults an expense to today in the current month and to the 1st in any other", () => {
    const halfPastMidnight = new Date(2026, 9, 1, 0, 30);

    expect(getDefaultExpenseDate("2026-10", halfPastMidnight)).toBe("2026-10-01");
    expect(getDefaultExpenseDate("2026-09", halfPastMidnight)).toBe("2026-09-01");
    expect(getDefaultExpenseDate("2026-09", new Date(2026, 8, 30, 23, 30))).toBe("2026-09-30");
    // No month yet, so no date.
    expect(getDefaultExpenseDate("", halfPastMidnight)).toBe("");
  });

  it("gives a month's last day, leap years included", () => {
    expect(getBudgetMonthLastDate("2026-09")).toBe("2026-09-30");
    expect(getBudgetMonthLastDate("2026-02")).toBe("2026-02-28");
    expect(getBudgetMonthLastDate("2028-02")).toBe("2028-02-29");
    expect(getBudgetMonthLastDate("")).toBe("");
  });

  it("knows whether a date falls inside a budget month", () => {
    expect(isDateInBudgetMonth("2026-09-30", "2026-09")).toBe(true);
    expect(isDateInBudgetMonth("2026-10-01", "2026-09")).toBe(false);
    expect(isDateInBudgetMonth("2026-09-30", "")).toBe(false);
  });

  it("steps a month key forward and backward with pure arithmetic, including year rollover", () => {
    expect(getAdjacentBudgetMonthKey("2026-04", 1)).toBe("2026-05");
    expect(getAdjacentBudgetMonthKey("2026-04", -1)).toBe("2026-03");
    expect(getAdjacentBudgetMonthKey("2026-01", -1)).toBe("2025-12");
    expect(getAdjacentBudgetMonthKey("2026-12", 1)).toBe("2027-01");
  });

  it("formats a month key's label the same regardless of runtime zone", () => {
    expect(formatBudgetMonthLabel("2026-09")).toBe("September 2026");
  });
});
