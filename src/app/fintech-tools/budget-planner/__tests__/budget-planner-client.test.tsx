import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { BudgetPlannerClient } from "../budget-planner-client";
import { BUDGET_PLANNER_STORAGE_KEY } from "@/lib/budgetPlanner";
import { toLocalDateKey } from "@/lib/date-formatters";
import { downloadFile } from "@/lib/downloadFile";

jest.mock("@/lib/downloadFile", () => ({ downloadFile: jest.fn() }));

describe("BudgetPlannerClient", () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(Date.parse("2026-04-03T16:00:00.000Z"));
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  beforeEach(() => {
    localStorage.clear();
  });

  it("seeds the current month into localStorage on first render", async () => {
    render(<BudgetPlannerClient />);

    expect(screen.getByRole("heading", { name: "Budget Planner" })).toBeVisible();
    expect(screen.getByLabelText("Budget month")).toHaveValue("2026-04");

    await waitFor(() => {
      const stored = localStorage.getItem(BUDGET_PLANNER_STORAGE_KEY);
      expect(stored).not.toBeNull();
    });

    const months = JSON.parse(localStorage.getItem(BUDGET_PLANNER_STORAGE_KEY) || "{}");
    expect(months["2026-04"]).toBeDefined();
    expect(months["2026-04"].categories.length).toBeGreaterThan(1);
  });

  it("copies a saved plan and records recurring bills only once", () => {
    localStorage.setItem(BUDGET_PLANNER_STORAGE_KEY, JSON.stringify({ "2026-03": {
      monthKey: "2026-03", income: 2000, savingsTarget: 200,
      categories: [{ id: "housing", name: "Housing", budgetedAmount: 1000, carryForward: true }],
      expenses: [{ id: "paid", categoryId: "housing", amount: 900, date: "2026-03-01", note: "Rent" }],
      recurringExpenses: [{ id: "rent", categoryId: "housing", amount: 900, day: 1, note: "Rent" }],
    } }));
    render(<BudgetPlannerClient />);
    fireEvent.click(screen.getByText("Reuse a plan and recurring bills"));
    const copy = screen.getByRole("button", { name: "Copy previous month’s plan" });
    fireEvent.click(copy);
    expect(screen.getByLabelText("Monthly income")).toHaveValue(2000);
    expect(screen.getByText(/Includes \$100 carried in/)).toBeInTheDocument();
    const record = screen.getByRole("button", { name: /Record this month’s bills/ });
    fireEvent.click(record);
    // Each goes off with its own press, so it stays focusable and a second press does nothing.
    for (const button of [copy, record]) {
      expect(button).toBeEnabled();
      expect(button).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(button);
    }
    const saved = JSON.parse(localStorage.getItem(BUDGET_PLANNER_STORAGE_KEY) ?? "{}")["2026-04"];
    expect(saved.expenses).toHaveLength(1);
    expect(saved.expenses[0]).toMatchObject({ date: "2026-04-01", amount: 900 });
  });

  it("ends the check register on the same amount the month bar calls left to spend", async () => {
    localStorage.setItem(
      BUDGET_PLANNER_STORAGE_KEY,
      JSON.stringify({
        "2026-04": {
          monthKey: "2026-04",
          income: 7200,
          savingsTarget: 1000,
          categories: [{ id: "groceries", name: "Groceries", budgetedAmount: 600 }],
          expenses: [
            { id: "e1", categoryId: "groceries", amount: 120, date: "2026-04-01", note: "Market" },
            { id: "e2", categoryId: "groceries", amount: 45, date: "2026-04-02", note: "Bakery" },
          ],
        },
      })
    );

    render(<BudgetPlannerClient />);

    // 7200 income, 1000 set aside, 165 spent.
    const matches = await screen.findAllByText("$6,035");
    expect(matches.some((el) => el.classList.contains("bp-sum-value"))).toBe(true);
    const balances = screen.getAllByRole("cell").filter((cell) => cell.getAttribute("data-label") === "Balance");
    expect(balances[balances.length - 1]).toHaveTextContent("$6,035");
  });

  it("hydrates saved values and seeds a new month when the selector changes", async () => {
    localStorage.setItem(
      BUDGET_PLANNER_STORAGE_KEY,
      JSON.stringify({
        "2026-04": {
          monthKey: "2026-04",
          income: 7200,
          savingsTarget: 1400,
          categories: [
            { id: "housing", name: "Housing", budgetedAmount: 2200 },
            { id: "groceries", name: "Groceries", budgetedAmount: 600 },
          ],
          expenses: [],
        },
      })
    );

    render(<BudgetPlannerClient />);

    expect(screen.getByLabelText("Monthly income")).toHaveValue(7200);
    expect(screen.getByLabelText("Savings target")).toHaveValue(1400);

    fireEvent.change(screen.getByLabelText("Budget month"), {
      target: { value: "2026-05" },
    });

    await waitFor(() => {
      expect(screen.getAllByText("May 2026").length).toBeGreaterThan(0);
    });

    const months = JSON.parse(localStorage.getItem(BUDGET_PLANNER_STORAGE_KEY) || "{}");
    expect(months["2026-05"]).toBeDefined();
    expect(months["2026-05"].categories.length).toBeGreaterThan(1);
  });

  it("supports add, rename, rebudget, and delete category flows", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<BudgetPlannerClient />);

    await user.type(screen.getByLabelText("New envelope name"), "Travel");
    await user.click(screen.getByRole("button", { name: "Add category" }));

    const travelNameInput = screen.getByLabelText("Category name for Travel");
    expect(travelNameInput).toBeVisible();

    fireEvent.change(screen.getByLabelText("Budget amount for Travel"), {
      target: { value: "300" },
    });

    fireEvent.change(travelNameInput, {
      target: { value: "Summer Travel" },
    });
    fireEvent.blur(travelNameInput);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Summer Travel")).toBeVisible();
    });

    const monthsAfterEdit = JSON.parse(localStorage.getItem(BUDGET_PLANNER_STORAGE_KEY) || "{}");
    const travelCategory = monthsAfterEdit["2026-04"].categories.find(
      (category: { name: string }) => category.name === "Summer Travel"
    );
    expect(travelCategory?.budgetedAmount).toBe(300);

    await user.click(screen.getByLabelText("Delete Summer Travel"));
    expect(screen.getByLabelText("Category name for Summer Travel")).toBeVisible();
    await user.click(screen.getByLabelText("Confirm delete Summer Travel"));

    expect(screen.queryByLabelText("Category name for Summer Travel")).not.toBeInTheDocument();
  });

  it("supports add, edit, and delete expense flows", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<BudgetPlannerClient />);

    await user.selectOptions(
      screen.getByLabelText("Expense category"),
      within(screen.getByLabelText("Expense category")).getByRole("option", { name: "Groceries" })
    );
    await user.type(screen.getByLabelText("Expense amount"), "125.45");
    fireEvent.change(screen.getByLabelText("Expense date"), {
      target: { value: "2026-04-05" },
    });
    await user.type(screen.getByLabelText("Expense note"), "Groceries run");
    await user.click(screen.getByRole("button", { name: "Add expense" }));

    expect(screen.getAllByText("Groceries run").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$125.45").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Edit Groceries run expense" }));
    expect(screen.getByRole("button", { name: "Save expense" })).toBeVisible();

    await user.clear(screen.getByLabelText("Expense amount"));
    await user.type(screen.getByLabelText("Expense amount"), "140");
    await user.click(screen.getByRole("button", { name: "Save expense" }));

    expect(screen.getAllByText("$140").length).toBeGreaterThan(0);

    // The note names the row, and the category does for an expense without one.
    expect(screen.getByRole("rowheader")).toHaveTextContent("Groceries run");
    await user.type(screen.getByLabelText("Expense amount"), "9");
    await user.click(screen.getByRole("button", { name: "Add expense" }));
    expect(screen.getAllByRole("rowheader").map((cell) => cell.textContent)).toContain("Housing");

    await user.click(screen.getByRole("button", { name: "Delete Groceries run expense" }));
    expect(screen.getAllByText("Groceries run").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Confirm delete Groceries run expense" }));

    expect(screen.queryAllByText("Groceries run")).toHaveLength(0);
  });

  // A write that removes or disables the focused control used to drop focus
  // to the page, so a keyboard user started over from the top each time.
  it("keeps keyboard focus on the task after each add, save, delete, and reset step", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<BudgetPlannerClient />);
    const amount = screen.getByLabelText("Expense amount");
    const note = screen.getByLabelText("Expense note");

    await user.type(amount, "20");
    await user.type(note, "Coffee");
    await user.click(screen.getByRole("button", { name: "Add expense" }));
    expect(amount).toHaveFocus();
    await user.type(amount, "35");
    await user.type(note, "Lunch");
    await user.click(screen.getByRole("button", { name: "Add expense" }));
    expect(amount).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Edit Coffee expense" }));
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(amount).toHaveFocus();

    // A deleted row hands focus to the row left beside it, then to Amount once the ledger is empty.
    await user.click(screen.getByRole("button", { name: "Delete Coffee expense" }));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Confirm delete Coffee expense" }));
    expect(screen.getByRole("button", { name: "Edit Lunch expense" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Delete Lunch expense" }));
    await user.click(screen.getByRole("button", { name: "Confirm delete Lunch expense" }));
    expect(amount).toHaveFocus();

    const names = screen.getAllByLabelText(/^Category name for /);
    await user.click(screen.getByRole("button", { name: "Delete Housing" }));
    await user.click(screen.getByRole("button", { name: "Confirm delete Housing" }));
    expect(names[1]).toHaveFocus();

    // Asking moves focus to Cancel, so a second Enter backs out, and Cancel hands it back.
    await user.click(screen.getByRole("button", { name: "Reset month" }));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Reset month" })).toHaveFocus();
  });

  it("doesn't reset the month on the second half of a double click", () => {
    render(<BudgetPlannerClient />);
    fireEvent.change(screen.getByLabelText("Monthly income"), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset month" }), { detail: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Reset month?" }), { detail: 2 });
    expect(screen.getByLabelText("Monthly income")).toHaveValue(5000);
    fireEvent.click(screen.getByRole("button", { name: "Reset month?" }), { detail: 1 });
    expect(screen.getByLabelText("Monthly income")).toHaveValue(0);
  });

  it("sets a half typed expense aside for the one being edited, and keeps typing when another tab deleted that one", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<BudgetPlannerClient />);
    const amount = screen.getByLabelText("Expense amount");
    const note = screen.getByLabelText("Expense note");
    await user.type(amount, "20");
    await user.type(note, "Coffee");
    await user.click(screen.getByRole("button", { name: "Add expense" }));

    await user.type(amount, "8");
    await user.type(note, "Taxi");
    await user.click(screen.getByRole("button", { name: "Edit Coffee expense" }));
    expect(note).toHaveValue("Coffee");
    expect(screen.getByText(/^The expense you were typing comes back/, { selector: ".bp-note" })).toBeVisible();
    await user.type(note, " beans");
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(note).toHaveValue("Taxi");
    expect(screen.getByRole("heading", { name: "Expenses ledger" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }), { detail: 2 });
    expect(screen.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Coffee beans"]);

    await user.click(screen.getByRole("button", { name: "Edit Coffee beans expense" }));
    await user.type(note, " and milk");
    const saved = JSON.parse(localStorage.getItem(BUDGET_PLANNER_STORAGE_KEY)!);
    saved["2026-04"].expenses = [];
    const payload = JSON.stringify(saved);
    act(() => {
      localStorage.setItem(BUDGET_PLANNER_STORAGE_KEY, payload);
      window.dispatchEvent(new StorageEvent("storage", { key: BUDGET_PLANNER_STORAGE_KEY, newValue: payload }));
    });
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(screen.getByRole("alert")).toHaveTextContent("This expense is no longer in the ledger");
    expect(note).toHaveValue("Coffee beans and milk");
    await user.click(screen.getByRole("button", { name: "Add expense" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(note).toHaveValue("Taxi");
    expect(screen.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Coffee beans and milk"]);
  });

  // Storage can refuse the write, and the line above the form is the one that says so.
  it("says when a recurring bill is added or removed, and never leaves Added up once the bill is gone", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<BudgetPlannerClient />);
    await user.click(screen.getByText("Reuse a plan and recurring bills"));
    const status = document.querySelector(".bp-repeat-status")!;
    expect(status).toHaveAttribute("role", "status");
    expect(status).toBeEmptyDOMElement();
    const save = async (name: string) => {
      await user.type(screen.getByLabelText("Bill name"), name);
      await user.type(screen.getByLabelText("Bill amount"), "50");
      await user.click(screen.getByRole("button", { name: "Save recurring bill" }));
    };

    await save("Rent");
    await save("Phone");
    expect(status).toHaveTextContent("Added Phone.");

    await user.click(screen.getByRole("button", { name: "Remove recurring bill Phone" }));
    expect(status).toHaveTextContent("Added Phone.");
    await user.click(screen.getByRole("button", { name: "Confirm remove recurring bill Phone" }));
    expect(status).toHaveTextContent("Removed Phone.");
    expect(screen.getByRole("button", { name: "Remove recurring bill Rent" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Remove recurring bill Rent" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove recurring bill Rent" }));
    expect(status).toHaveTextContent("Removed Rent.");
    expect(screen.getByLabelText("Bill name")).toHaveFocus();

    await save("Water");
    expect(status).toHaveTextContent("Added Water.");
    await user.click(screen.getByRole("button", { name: "Reset month" }));
    await user.click(screen.getByRole("button", { name: "Reset month?" }));
    expect(status).toBeEmptyDOMElement();
  });

  // A plan copied from the month before keeps its ids, so React would carry the rows across.
  it("starts the delete buttons and the bill message over in another month", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const plan = (monthKey: string) => ({
      monthKey, income: 1000, savingsTarget: 0,
      categories: [{ id: "a", name: "Pets", budgetedAmount: 0 }, { id: "b", name: "Home", budgetedAmount: 0 }],
      expenses: [],
      recurringExpenses: [{ id: "rent", categoryId: "b", amount: 50, day: 1, note: "Rent" }, { id: "phone", categoryId: "b", amount: 20, day: 1, note: "Phone" }],
    });
    localStorage.setItem(BUDGET_PLANNER_STORAGE_KEY, JSON.stringify({ "2026-03": plan("2026-03"), "2026-04": plan("2026-04") }));
    render(<BudgetPlannerClient />);
    await user.click(screen.getByText("Reuse a plan and recurring bills"));
    const status = document.querySelector(".bp-repeat-status")!;
    await user.click(screen.getByRole("button", { name: "Remove recurring bill Phone" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove recurring bill Phone" }));
    expect(status).toHaveTextContent("Removed Phone.");

    await user.click(screen.getByRole("button", { name: "Delete Pets" }));
    await user.click(screen.getByRole("button", { name: "Remove recurring bill Rent" }));
    fireEvent.change(screen.getByLabelText("Budget month"), { target: { value: "2026-03" } });
    expect(screen.getByRole("button", { name: "Delete Pets" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Remove recurring bill Rent" })).toBeVisible();
    expect(status).toBeEmptyDOMElement();
    // The message goes with its month, so a trip back doesn't bring it up again.
    fireEvent.change(screen.getByLabelText("Budget month"), { target: { value: "2026-04" } });
    expect(status).toBeEmptyDOMElement();

    fireEvent.change(screen.getByLabelText("Budget month"), { target: { value: "2026-05" } });
    expect(status).toBeEmptyDOMElement();
  });

  it("refuses an envelope name that is empty or only spaces", () => {
    render(<BudgetPlannerClient />);
    const field = screen.getByLabelText("New envelope name");

    expect(field).toBeInvalid();
    fireEvent.change(field, { target: { value: "   " } });
    expect(field).toBeInvalid();
    fireEvent.change(field, { target: { value: " Pets " } });
    expect(field).toBeValid();
  });

  it("turns back a second envelope with a name already in use", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<BudgetPlannerClient />);
    const field = screen.getByLabelText("New envelope name");

    await user.type(field, " housing ");
    expect(screen.getByText("You already have a Housing envelope.")).toBeVisible();
    expect(field).toHaveAttribute("aria-invalid", "true");
    await user.click(screen.getByRole("button", { name: "Add category" }));

    expect(screen.getAllByLabelText(/^Category name for Housing$/i)).toHaveLength(1);
  });

  it("keeps a typed negative income on screen with a note and leaves the saved income alone", () => {
    render(<BudgetPlannerClient />);
    const income = screen.getByLabelText("Monthly income");
    fireEvent.change(income, { target: { value: "5200" } });

    fireEvent.change(income, { target: { value: "-100" } });
    expect(income).toHaveValue(-100);
    expect(screen.getByText("Income can't be negative.")).toBeVisible();
    expect(JSON.parse(localStorage.getItem(BUDGET_PLANNER_STORAGE_KEY) || "{}")["2026-04"].income).toBe(5200);

    fireEvent.blur(income);
    expect(income).toHaveValue(5200);
    expect(screen.queryByText("Income can't be negative.")).toBeNull();
  });

  it("lets a category name stay blank while retyping and commits it on blur", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<BudgetPlannerClient />);
    const name = screen.getByLabelText("Category name for Housing");

    await user.clear(name);
    expect(name).toHaveValue("");
    await user.type(name, "Home costs");
    await user.tab();

    expect(screen.getByLabelText("Category name for Home costs")).toHaveValue("Home costs");
    const months = JSON.parse(localStorage.getItem(BUDGET_PLANNER_STORAGE_KEY) || "{}");
    expect(months["2026-04"].categories[0].name).toBe("Home costs");

    await user.clear(screen.getByLabelText("Category name for Home costs"));
    await user.tab();
    expect(screen.getByLabelText("Category name for Home costs")).toHaveValue("Home costs");
  });

  it("prints no month or date in the server render, so a page built last month still hydrates", () => {
    // The month and today are the visitor's own, read after mount.
    const html = renderToString(<BudgetPlannerClient />);

    expect(html).toContain("this month");
    expect(html).not.toContain("April 2026");
    expect(html).not.toContain("2026-04");
  });

  it("hydrates a page built last month without a mismatch, then shows this month", async () => {
    // The server render stands in for the last build of March.
    jest.setSystemTime(new Date(2026, 2, 31, 12));
    const html = renderToString(<BudgetPlannerClient />);
    jest.setSystemTime(Date.parse("2026-04-03T16:00:00.000Z"));

    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const recoverable: unknown[] = [];

    const root = await act(async () =>
      hydrateRoot(container, <BudgetPlannerClient />, {
        onRecoverableError: (error) => recoverable.push(error),
      })
    );

    expect(recoverable).toEqual([]);
    expect(errorSpy).not.toHaveBeenCalled();
    expect(container.querySelector(".bp-month-name")).toHaveTextContent("April 2026");
    expect(within(container).getByLabelText("Budget month")).toHaveValue("2026-04");

    act(() => root.unmount());
    container.remove();
    errorSpy.mockRestore();
  });

  it("opens on the visitor's own month and day", () => {
    render(<BudgetPlannerClient />);

    expect(screen.getAllByText("April 2026").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Expense date")).toHaveValue(toLocalDateKey(new Date()));
  });

  it("holds an expense to the month it is logged under", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<BudgetPlannerClient />);
    const date = screen.getByLabelText("Expense date");

    expect(date).toHaveAttribute("min", "2026-04-01");
    expect(date).toHaveAttribute("max", "2026-04-30");

    await user.type(screen.getByLabelText("Expense amount"), "20");
    fireEvent.change(date, { target: { value: "2026-05-01" } });

    expect(date).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Pick a date in April 2026.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Add expense" })).toBeDisabled();

    fireEvent.change(date, { target: { value: "2026-04-30" } });

    expect(screen.queryByText("Pick a date in April 2026.")).toBeNull();
    expect(screen.getByRole("button", { name: "Add expense" })).toBeEnabled();
  });

  it("hands the month's ledger to the browser as a CSV named for the month", () => {
    localStorage.setItem(
      BUDGET_PLANNER_STORAGE_KEY,
      JSON.stringify({
        "2026-04": {
          monthKey: "2026-04",
          income: 3000,
          savingsTarget: 0,
          categories: [{ id: "groceries", name: "Groceries", budgetedAmount: 600 }],
          expenses: [{ id: "e1", categoryId: "groceries", amount: 120, date: "2026-04-01", note: "Market, weekly" }],
        },
      })
    );
    render(<BudgetPlannerClient />);

    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));

    expect(downloadFile).toHaveBeenCalledTimes(1);
    const [filename, text, type] = jest.mocked(downloadFile).mock.calls[0];
    expect(filename).toBe("budget-2026-04.csv");
    expect(type).toBe("text/csv;charset=utf-8");
    expect(text).toContain('2026-04-01,Groceries,"Market, weekly",120');
    expect(text).toContain("Remaining to spend,2880");
  });

  // A browser moves a reordered input in the page, which drops its focus, so
  // an envelope must hold its place while its budget is typed.
  it("keeps envelopes in the order they were added when a typed budget crosses what was spent", () => {
    localStorage.setItem(
      BUDGET_PLANNER_STORAGE_KEY,
      JSON.stringify({
        "2026-04": {
          monthKey: "2026-04",
          income: 5000,
          savingsTarget: 0,
          categories: [
            { id: "housing", name: "Housing", budgetedAmount: 2200 },
            { id: "groceries", name: "Groceries", budgetedAmount: 0 },
          ],
          expenses: [
            { id: "rent", categoryId: "housing", amount: 2000, date: "2026-04-01", note: "Rent" },
            { id: "market", categoryId: "groceries", amount: 120, date: "2026-04-02", note: "Market" },
          ],
        },
      })
    );
    render(<BudgetPlannerClient />);
    const names = () =>
      screen.getAllByLabelText(/^Category name for /).map((input) => (input as HTMLInputElement).value);

    // Groceries is the one over budget, and it still follows Housing.
    expect(names()).toEqual(["Housing", "Groceries"]);
    for (const typed of ["6", "60", "600"]) {
      fireEvent.change(screen.getByLabelText("Budget amount for Housing"), { target: { value: typed } });
      expect(names()).toEqual(["Housing", "Groceries"]);
    }
    expect(screen.getByText("$2,000 spent, over by $1,400")).toBeInTheDocument();
  });

  // Firefox and desktop Safari draw the month field as text, where every
  // keystroke short of a whole month used to snap back. jsdom empties any
  // partial month, so the empty value stands in for a month half typed.
  it("holds a month that is not whole yet and puts the month back when the field is left", async () => {
    render(<BudgetPlannerClient />);
    const month = screen.getByLabelText("Budget month");

    fireEvent.change(month, { target: { value: "" } });
    expect(month).toHaveValue("");
    expect(screen.getAllByText("April 2026").length).toBeGreaterThan(0);

    fireEvent.change(month, { target: { value: "2026-05" } });
    expect(month).toHaveValue("2026-05");
    await waitFor(() => expect(screen.getAllByText("May 2026").length).toBeGreaterThan(0));

    fireEvent.change(month, { target: { value: "" } });
    fireEvent.blur(month);
    expect(month).toHaveValue("2026-05");
  });

  it("puts the month, income, and savings target ahead of the envelopes and the figures", () => {
    const { container } = render(<BudgetPlannerClient />);
    const savings = screen.getByLabelText("Savings target");
    const follows = (node: Element | null) =>
      Boolean(node && savings.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);

    expect(follows(screen.getByLabelText("Budget month"))).toBe(false);
    expect(follows(screen.getByLabelText("Monthly income"))).toBe(false);
    expect(follows(container.querySelector(".bp-sum-value"))).toBe(true);
    expect(follows(container.querySelector(".bp-envelope-grid"))).toBe(true);
  });
});
