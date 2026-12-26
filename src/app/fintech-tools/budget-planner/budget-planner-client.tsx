"use client";

import { type FormEvent, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ArrowRight, Download, Plus, RotateCcw } from "lucide-react";
import {
  BUDGET_PLANNER_STORAGE_KEY,
  buildBudgetCsv,
  formatBudgetMonthLabel,
  getAdjacentBudgetMonthKey,
  getBudgetMonthLastDate,
  getCurrentBudgetMonthKey,
  getDefaultExpenseDate,
  isBudgetMonthKey,
  isDateInBudgetMonth,
  sanitizeNonNegativeAmount,
} from "@/lib/budgetPlanner";
import { downloadFile } from "@/lib/downloadFile";
import { StorageNotice } from "@/components/StorageNotice";
import { ConfirmRemove } from "@/components/ui/ConfirmRemove";
import { useBudgetPlanner } from "@/hooks/useBudgetPlanner";
import { useClientNow } from "@/hooks/useClientNow";
import { useLocalStoragePersistenceStatus } from "@/hooks/useLocalStorageString";
import { mergeTyping, useSharedForm } from "@/hooks/useSharedForm";
import { useStatusLine } from "@/hooks/useStatusLine";
import { ignoreSecondPress, isSecondPress } from "@/lib/doublePress";
import type { BudgetCategorySummary, BudgetExpense } from "@/types/budget";
import { checkRegister, envelope } from "./envelopes";
import { BudgetRepeatingCosts } from "./BudgetRepeatingCosts";
import "./budget-planner.css";
import { formatDollars } from "@/lib/utils";

interface ExpenseDraft {
  categoryId: string;
  amount: string;
  /** Null until the visitor sets one, which reads as the active month's default day. */
  date: string | null;
  note: string;
}

function formatSignedCurrency(value: number) {
  if (value > 0) return formatDollars(value);
  if (value < 0) return `-${formatDollars(Math.abs(value))}`;
  return formatDollars(0);
}

// tz-local: `iso` is the visitor's own logged expense date, entered through
// <input type="date"> and stored in this browser only, so it formats in the
// visitor's own zone rather than a pinned one.
const EXPENSE_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

function formatExpenseDate(iso: string): string {
  // ISO YYYY-MM-DD constructed in local time so a user's "today" lines up
  // with the calendar. Appending T00:00 avoids the UTC-offset off-by-one.
  const date = new Date(`${iso}T00:00`);
  return Number.isNaN(date.getTime()) ? iso : EXPENSE_DATE_FORMATTER.format(date);
}

function createEmptyExpenseDraft(categoryId = ""): ExpenseDraft {
  return {
    categoryId,
    amount: "",
    date: null,
    note: "",
  };
}

function expenseToDraft({ categoryId, amount, date, note }: BudgetExpense): ExpenseDraft {
  return { categoryId, amount: String(amount), date, note };
}

function CategoryNameField({
  id,
  name,
  onRename,
}: {
  id: string;
  name: string;
  onRename: (id: string, name: string) => void;
}) {
  const [draft, setDraft] = useState(name);
  const [savedName, setSavedName] = useState(name);
  if (savedName !== name) {
    setSavedName(name);
    setDraft(name);
  }

  return (
    <input
      aria-label={`Category name for ${name}`}
      type="text"
      value={draft}
      // The field is narrower than a long name, so hovering shows all of it.
      title={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const trimmed = draft.trim();
        if (trimmed) onRename(id, trimmed);
        setDraft(trimmed || name);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      className="bp-envelope-name"
    />
  );
}

/**
 * One envelope per category. The envelope is the object, so it carries its
 * own name, its budget, and what is left, with the fill strip and the torn
 * flap as marks that repeat the printed reading and never replace it.
 */
function Envelope({
  category,
  onRename,
  onBudget,
  onDelete,
  onCarry,
  hasRecurringBills,
}: {
  category: BudgetCategorySummary;
  onRename: (id: string, name: string) => void;
  onBudget: (id: string, amount: number) => void;
  onDelete: (id: string) => void;
  onCarry: (id: string) => void;
  hasRecurringBills: boolean;
}) {
  const displayName = category.name || "Untitled";
  const hasLinkedExpenses = category.expenseCount > 0;
  const cannotDelete = hasLinkedExpenses || hasRecurringBills;
  const { fill, torn, overBy } = envelope(category.spent, category.availableAmount);
  const metaId = `category-${category.id}-meta`;
  const entries = `${category.expenseCount} ${category.expenseCount === 1 ? "entry" : "entries"}`;

  let reading: string;
  if (torn) reading = `${formatDollars(category.spent)} spent, over by ${formatDollars(overBy)}`;
  else if (category.availableAmount === 0 && category.spent === 0) reading = "Nothing budgeted yet";
  else reading = `${formatDollars(category.spent)} spent, ${formatDollars(category.remaining)} left`;

  return (
    <li className="bp-envelope" data-torn={torn ? "true" : "false"}>
      <span className="bp-envelope-flap" aria-hidden="true" />
      <CategoryNameField id={category.id} name={displayName} onRename={onRename} />
      <label className="bp-envelope-budget">
        <span aria-hidden="true">$</span>
        <input
          aria-label={`Budget amount for ${displayName}`}
          type="number"
          min="0"
          step="25"
          value={String(category.budgetedAmount)}
          onChange={(event) => onBudget(category.id, Number(event.target.value))}
        />
      </label>
      <p className="bp-envelope-reading" data-over={torn || undefined}>
        {reading}
      </p>
      {Boolean(category.carriedAmount) && <p className="bp-envelope-meta">Includes {formatDollars(category.carriedAmount ?? 0)} carried in</p>}
      <label className="bp-carry"><input type="checkbox" checked={category.carryForward === true} onChange={() => onCarry(category.id)} />Carry unused {displayName} balance forward</label>
      <div className="bp-envelope-foot">
        {/* Seeded category ids are random until the saved month loads, so the id
            only prints once it is needed, which keeps the server and client markup equal. */}
        <p className="bp-envelope-meta" id={cannotDelete ? metaId : undefined}>
          {entries}
          {hasRecurringBills ? ", remove recurring bills and any linked expenses before deleting" : hasLinkedExpenses ? ", remove linked expenses before deleting" : ""}
        </p>
        {/* The last envelope is followed by the New envelope form, so focus always has a field to land on. */}
        <ConfirmRemove
          name={displayName}
          label="Delete"
          keepLabel="Cancel"
          className="bp-link"
          aria-describedby={cannotDelete ? metaId : undefined}
          disabled={cannotDelete}
          onConfirm={() => onDelete(category.id)}
        />
      </div>
      <span className="bp-envelope-fill" aria-hidden="true">
        <span style={{ width: `${fill * 100}%` }} />
      </span>
    </li>
  );
}

export function BudgetPlannerClient() {
  // The month and today are the visitor's own, read after mount. The page is
  // prerendered, so a month printed at build time is last month's for every
  // visitor between the 1st and the next deploy, and hydration fails on it.
  const now = useClientNow();
  const {
    activeMonth,
    activeMonthKey,
    summary,
    selectMonth,
    updateIncome,
    updateSavingsTarget,
    addCategory,
    renameCategory,
    updateCategoryBudget,
    removeCategory,
    addExpense,
    updateExpense,
    removeExpense,
    findExpense,
    clearMonth,
    canCopyPrevious, copyPreviousPlan, toggleCarryForward,
    addRecurringBill, removeRecurringBill, recordMonthlyBills,
  } = useBudgetPlanner(now === null ? "" : getCurrentBudgetMonthKey(new Date(now)));
  const persistenceStatus = useLocalStoragePersistenceStatus(BUDGET_PLANNER_STORAGE_KEY);
  const ids = useId();
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const resetButtonRef = useRef<HTMLButtonElement | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  // Firefox and desktop Safari draw type="month" as a text field, so a month
  // that is still being typed is held here until it is a whole YYYY-MM key.
  const [monthDraft, setMonthDraft] = useState<string | null>(null);
  // A typed negative income stays in the field with a note until the field is
  // left, rather than turning into 0 under the cursor.
  const [incomeDraft, setIncomeDraft] = useState<string | null>(null);
  const [expenseStatus, say] = useStatusLine();
  const ledgerHeadingRef = useRef<HTMLHeadingElement>(null);
  const expenseForm = useSharedForm({
    noun: "expense",
    blank: () => createEmptyExpenseDraft(activeMonth.categories[0]?.id ?? ""),
    say,
    headingRef: ledgerHeadingRef,
  });
  const expenseDraft = expenseForm.draft;
  /** What a draft saves, with the first category and the month's own day standing in where nothing is set. */
  const toExpense = ({ categoryId, amount, date, note }: ExpenseDraft) => ({
    categoryId: activeMonth.categories.some((category) => category.id === categoryId)
      ? categoryId
      : activeMonth.categories[0]?.id ?? "",
    amount: sanitizeNonNegativeAmount(amount),
    date: date ?? (now === null ? "" : getDefaultExpenseDate(activeMonthKey, new Date(now))),
    note,
  });
  const { categoryId: resolvedExpenseCategoryId, date: expenseDate } = toExpense(expenseDraft);

  // An amount that is typed but not above zero would log a $0 expense, so say so at the field.
  const amountInvalid = expenseDraft.amount.trim() !== "" && !(Number(expenseDraft.amount) > 0);
  // An expense is filed under the month on screen, so a date in another month is turned back at the field.
  const dateOutsideMonth = expenseDate !== "" && !isDateInBudgetMonth(expenseDate, activeMonthKey);
  // Two envelopes with one name would list twice in the Category select with nothing to tell them apart.
  const typedCategoryName = newCategoryName.trim().toLowerCase();
  const duplicateCategory = typedCategoryName
    ? activeMonth.categories.find((category) => category.name.trim().toLowerCase() === typedCategoryName)
    : undefined;

  // Empty until the month is known, which the Categories line prints as "this month".
  const monthLabel = formatBudgetMonthLabel(activeMonthKey);
  const totalIncome = activeMonth.income;
  const totalExpenses = summary.spentTotal;
  const remaining = summary.remainingToSpend;
  const leftToAssign = summary.remainingToBudget;
  const percentSpent = useMemo(() => {
    // With no income there is no percentage to report, even when money was spent.
    if (totalIncome <= 0) return null;
    return Math.min(999, Math.round((totalExpenses / totalIncome) * 100));
  }, [totalIncome, totalExpenses]);

  const register = useMemo(
    () => checkRegister(summary.availableToBudget, summary.expenseEntries),
    [summary.availableToBudget, summary.expenseEntries]
  );

  // Envelopes keep the order their categories were added in. The summary puts
  // over-budget categories first, which moved an envelope out from under the
  // cursor as soon as a typed budget crossed what was spent.
  const envelopes = activeMonth.categories.flatMap(
    (category) => summary.categorySummaries.find((entry) => entry.id === category.id) ?? []
  );

  function handleMonthChange(nextMonthKey: string) {
    if (!isBudgetMonthKey(nextMonthKey)) {
      setMonthDraft(nextMonthKey);
      return;
    }
    setMonthDraft(null);
    setConfirmReset(false);
    expenseForm.reset();
    selectMonth(nextMonthKey);
  }

  function handleExportCsv() {
    downloadFile(`budget-${activeMonthKey}.csv`, buildBudgetCsv(activeMonth, summary), "text/csv;charset=utf-8");
  }

  function handleResetMonth() {
    clearMonth();
    setConfirmReset(false);
    expenseForm.reset();
  }

  function handleAddCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = newCategoryName.trim();
    if (!trimmedName || duplicateCategory) return;

    addCategory(trimmedName);
    setNewCategoryName("");
  }

  function closeExpenseForm() {
    // Clearing the amount disables the submit button, which drops its focus, so
    // the next expense starts back at Amount.
    if (!expenseForm.close()) amountInputRef.current?.focus();
  }

  function handleExpenseSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resolvedExpenseCategoryId || amountInvalid || dateOutsideMonth) return;

    if (expenseForm.recordId) {
      const latest = findExpense(expenseForm.recordId);
      if (!latest) {
        // Another tab deleted it. The typing stays, and the button now adds it as a new expense.
        expenseForm.detach();
        return;
      }
      updateExpense(latest.id, toExpense(mergeTyping(expenseForm, expenseToDraft(latest))));
    } else {
      addExpense(toExpense(expenseDraft));
    }

    closeExpenseForm();
  }

  function handleEditExpense(expenseId: string) {
    const expense = findExpense(expenseId);
    if (!expense) return;

    // flushSync so the field holds this amount before focus goes to it.
    flushSync(() => expenseForm.open(expenseId, expenseToDraft(expense)));
    // On a phone the form sits a screen above the ledger row, so move there.
    amountInputRef.current?.focus();
  }

  return (
    <div className="bp" data-testid="budget-planner-shell">
      <div className="bp-page c97-shell c97-frame">
        <header className="bp-title">
          <h1>Budget Planner</h1>
          <p>
            Give every dollar of the month an envelope before you spend it, then log expenses against the envelopes as
            they happen.
          </p>
          {persistenceStatus === "memory-only" ? null : (
            <p className="bp-storage">Saved in this browser, no account needed.</p>
          )}
          <StorageNotice status={persistenceStatus} className="bp-storage">
            Browser storage is unavailable, so changes last only while this tab is open.
          </StorageNotice>
        </header>

        <p role="status" aria-live="polite" className="sr-only">
          {`${formatDollars(totalExpenses)} spent, ${formatDollars(remaining)} left to spend`}
        </p>

        {/* The plan comes first, so the month, income, and savings target sit above the figures and envelopes they drive. */}
        <section className="bp-month" aria-labelledby={`${ids}-month`}>
          <h2 id={`${ids}-month`} className="sr-only">
            Month and income
          </h2>
          <div className="bp-stepper">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => handleMonthChange(getAdjacentBudgetMonthKey(activeMonthKey, -1))}
              className="bp-icon-btn"
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <label className="bp-month-field">
              <span className="bp-label">Budget month</span>
              <input
                aria-label="Budget month"
                type="month"
                value={monthDraft ?? activeMonthKey}
                onChange={(event) => handleMonthChange(event.target.value)}
                onBlur={() => setMonthDraft(null)}
                className="bp-field"
              />
            </label>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => handleMonthChange(getAdjacentBudgetMonthKey(activeMonthKey, 1))}
              className="bp-icon-btn"
            >
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>

          <label className="bp-money">
            <span className="bp-label">Monthly income</span>
            <span className="bp-field bp-field-money">
              <span aria-hidden="true">$</span>
              <input
                aria-label="Monthly income"
                aria-invalid={incomeDraft !== null || undefined}
                aria-describedby={incomeDraft !== null ? "budget-income-error" : undefined}
                type="number"
                min="0"
                step="50"
                value={incomeDraft ?? String(activeMonth.income)}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setIncomeDraft(next < 0 ? event.target.value : null);
                  if (next >= 0) updateIncome(next);
                }}
                onBlur={() => setIncomeDraft(null)}
              />
            </span>
            {incomeDraft !== null ? (
              <span id="budget-income-error" className="bp-note">
                Income can&apos;t be negative.
              </span>
            ) : null}
          </label>
          <label className="bp-money">
            <span className="bp-label">Savings target</span>
            <span className="bp-field bp-field-money">
              <span aria-hidden="true">$</span>
              <input
                aria-label="Savings target"
                type="number"
                min="0"
                step="25"
                value={String(activeMonth.savingsTarget)}
                onChange={(event) => updateSavingsTarget(Number(event.target.value))}
              />
            </span>
          </label>

          <dl className="bp-sum">
            <div>
              <dt>Spent</dt>
              <dd className="bp-sum-value">{formatDollars(totalExpenses)}</dd>
              <dd className="bp-sum-note">{percentSpent === null ? "No income set" : `${percentSpent}% of income`}</dd>
            </div>
            <div>
              <dt>Left to spend</dt>
              <dd className="bp-sum-value" data-negative={remaining < 0 || undefined}>
                {formatSignedCurrency(remaining)}
              </dd>
              <dd className="bp-sum-note">
                {totalIncome <= 0 && totalExpenses <= 0
                  ? "Set an income first"
                  : remaining >= 0
                    ? "After savings target"
                    : `Over by ${formatDollars(Math.abs(remaining))}`}
              </dd>
            </div>
          </dl>

          <div className="bp-actions">
            <button type="button" onClick={handleExportCsv} className="bp-link">
              <Download size={16} aria-hidden="true" />
              Export CSV
            </button>
            {/* Asking moves focus to Cancel, so a second Enter can't confirm, and Cancel hands it back. */}
            <button
              ref={resetButtonRef}
              type="button"
              onClick={(event) => {
                if (!confirmReset) setConfirmReset(true);
                else if (!isSecondPress(event)) handleResetMonth();
              }}
              className="bp-link"
              data-danger={confirmReset || undefined}
            >
              <RotateCcw size={16} aria-hidden="true" />
              {confirmReset ? "Reset month?" : "Reset month"}
            </button>
            {confirmReset ? (
              <button
                autoFocus
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  resetButtonRef.current?.focus();
                }}
                className="bp-link"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </section>

        <BudgetRepeatingCosts month={activeMonth} canCopyPrevious={canCopyPrevious} onCopy={copyPreviousPlan}
          onAdd={addRecurringBill} onRemove={removeRecurringBill} onRecord={recordMonthlyBills} />

        <section className="bp-envelopes" aria-labelledby={`${ids}-categories`}>
          <div className="bp-section-head">
            <h2 id={`${ids}-categories`}>Categories</h2>
            <p>
              Budgeted {formatDollars(summary.budgetedTotal)} for{" "}
              <span className="bp-month-name">{monthLabel || "this month"}</span>,{" "}
              {leftToAssign >= 0
                ? `${formatDollars(leftToAssign)} left to assign`
                : `${formatDollars(Math.abs(leftToAssign))} more than the month has`}
            </p>
          </div>

          <ul className="bp-envelope-grid">
            {/* A copied plan keeps its ids, so the month in the key stops a half-pressed Delete from crossing over. */}
            {envelopes.map((category) => (
              <Envelope
                key={`${activeMonthKey}-${category.id}`}
                category={category}
                onRename={renameCategory}
                onBudget={updateCategoryBudget}
                onDelete={removeCategory}
                onCarry={toggleCarryForward}
                hasRecurringBills={Boolean(activeMonth.recurringExpenses?.some(bill => bill.categoryId === category.id))}
              />
            ))}
            <li className="bp-envelope-new">
              <form onSubmit={handleAddCategory}>
                <label>
                  <span className="bp-label">New envelope</span>
                  <input
                    aria-label="New envelope name"
                    aria-invalid={Boolean(duplicateCategory) || undefined}
                    aria-describedby={duplicateCategory ? "budget-envelope-name-error" : undefined}
                    type="text"
                    required
                    pattern=".*\S.*"
                    title="Type the envelope's name"
                    value={newCategoryName}
                    onChange={(event) => setNewCategoryName(event.target.value)}
                    placeholder="Travel, gifts, pets"
                    className="bp-field"
                  />
                  {duplicateCategory ? (
                    <span id="budget-envelope-name-error" className="bp-note">
                      You already have a {duplicateCategory.name} envelope.
                    </span>
                  ) : null}
                </label>
                <button type="submit" className="bp-btn">
                  <Plus size={16} aria-hidden="true" />
                  Add category
                </button>
              </form>
            </li>
          </ul>
        </section>

        <section className="bp-ledger" aria-labelledby={`${ids}-ledger`}>
          <div className="bp-section-head">
            <h2 ref={ledgerHeadingRef} tabIndex={-1} id={`${ids}-ledger`}>
              Expenses ledger
            </h2>
            <p>
              {summary.expenseEntries.length} {summary.expenseEntries.length === 1 ? "entry" : "entries"}
            </p>
          </div>

          {activeMonth.categories.length === 0 ? (
            <p id="budget-expense-needs-category" className="bp-note">
              Add a category above before logging expenses.
            </p>
          ) : null}
          {expenseForm.gone ? (
            <p role="alert" className="bp-note">
              This expense is no longer in the ledger, so the edit wasn’t saved. What you typed is still here to add as a
              new one.
            </p>
          ) : null}
          {expenseForm.heldLine ? <p className="bp-note">{expenseForm.heldLine}</p> : null}
          <p role="status" className="sr-only">
            {expenseStatus}
          </p>
          <form onSubmit={handleExpenseSubmit} className="bp-expense-form">
            <label>
              <span className="bp-label">Category</span>
              <select
                aria-label="Expense category"
                value={resolvedExpenseCategoryId}
                onChange={(event) => expenseForm.patch({ categoryId: event.target.value })}
                className="bp-field"
              >
                {activeMonth.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name || "Untitled"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="bp-label">Amount</span>
              <input
                ref={amountInputRef}
                aria-label="Expense amount"
                aria-invalid={amountInvalid || undefined}
                aria-describedby={amountInvalid ? "budget-expense-amount-error" : undefined}
                type="number"
                min="0"
                step="0.01"
                value={expenseDraft.amount}
                onChange={(event) => expenseForm.patch({ amount: event.target.value })}
                className="bp-field bp-num"
              />
              {amountInvalid ? (
                <span id="budget-expense-amount-error" className="bp-note">
                  Enter an amount above zero.
                </span>
              ) : null}
            </label>
            <label>
              <span className="bp-label">Date</span>
              <input
                aria-label="Expense date"
                aria-invalid={dateOutsideMonth || undefined}
                aria-describedby={dateOutsideMonth ? "budget-expense-date-error" : undefined}
                type="date"
                min={activeMonthKey ? `${activeMonthKey}-01` : undefined}
                max={getBudgetMonthLastDate(activeMonthKey) || undefined}
                value={expenseDate}
                onChange={(event) => expenseForm.patch({ date: event.target.value })}
                className="bp-field"
              />
              {dateOutsideMonth ? (
                <span id="budget-expense-date-error" className="bp-note">
                  Pick a date in {monthLabel}.
                </span>
              ) : null}
            </label>
            <label>
              <span className="bp-label">Note</span>
              <input
                aria-label="Expense note"
                type="text"
                maxLength={140}
                value={expenseDraft.note}
                onChange={(event) => expenseForm.patch({ note: event.target.value })}
                placeholder="Coffee, rent, groceries"
                className="bp-field"
              />
            </label>
            <div className="bp-expense-actions">
              <button
                type="submit"
                onClick={ignoreSecondPress}
                disabled={
                  !resolvedExpenseCategoryId || !expenseDraft.amount || amountInvalid || !expenseDate || dateOutsideMonth
                }
                className="bp-btn"
                aria-describedby={activeMonth.categories.length === 0 ? "budget-expense-needs-category" : undefined}
              >
                {expenseForm.recordId ? "Save expense" : "Add expense"}
              </button>
              {expenseForm.canCancel ? (
                <button
                  type="button"
                  onClick={(event) => {
                    if (!isSecondPress(event)) closeExpenseForm();
                  }}
                  className="bp-link"
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </form>

          {register.length === 0 ? (
            <p className="bp-empty">Ledger is empty. Add the first expense above.</p>
          ) : (
            <div className="bp-register-scroll" role="region" tabIndex={0} aria-label="Expense ledger">
              <table className="bp-register">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Note</th>
                    <th scope="col">Category</th>
                    <th scope="col" data-align="end">
                      Amount
                    </th>
                    <th scope="col" data-align="end">
                      Balance
                    </th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {register.map((row) => {
                    const displayNote = row.note || row.categoryName;
                    // The cell that names the row is its header, which is the category when there is no note.
                    const NoteCell = row.note ? "th" : "td";
                    const CategoryCell = row.note ? "td" : "th";
                    return (
                      <tr key={row.id}>
                        <td data-label="Date" title={row.date}>
                          {formatExpenseDate(row.date)}
                        </td>
                        <NoteCell scope={row.note ? "row" : undefined} data-label="Note" data-empty={row.note ? undefined : "true"}>
                          {row.note || "No note"}
                        </NoteCell>
                        <CategoryCell scope={row.note ? undefined : "row"} data-label="Category">
                          {row.categoryName}
                        </CategoryCell>
                        <td data-label="Amount" data-align="end">
                          {formatDollars(row.amount)}
                        </td>
                        <td data-label="Balance" data-align="end" data-negative={row.balance < 0 || undefined}>
                          {formatSignedCurrency(row.balance)}
                        </td>
                        <td className="bp-register-actions">
                          <button
                            type="button"
                            aria-label={`Edit ${displayNote} expense`}
                            onClick={() => handleEditExpense(row.id)}
                            className="bp-link"
                          >
                            Edit
                          </button>
                          <ConfirmRemove
                            name={`${displayNote} expense`}
                            label="Delete"
                            keepLabel="Cancel"
                            className="bp-link"
                            emptyFocusRef={amountInputRef}
                            onConfirm={() => {
                              removeExpense(row.id);
                              expenseForm.forget(row.id);
                            }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
