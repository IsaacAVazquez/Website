"use client";

import { useRef, useState, type FormEvent } from "react";
import type { BudgetMonth } from "@/types/budget";
import { ConfirmRemove } from "@/components/ui/ConfirmRemove";
import { formatDollars } from "@/lib/utils";

interface Props {
  month: BudgetMonth;
  canCopyPrevious: boolean;
  onCopy: () => void;
  onAdd: (draft: {
    categoryId: string;
    amount: number;
    day: number;
    note: string;
  }) => string | undefined;
  onRemove: (id: string) => void;
  onRecord: () => void;
}

export function BudgetRepeatingCosts({
  month,
  canCopyPrevious,
  onCopy,
  onAdd,
  onRemove,
  onRecord,
}: Props) {
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("1");
  const [note, setNote] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const bills = month.recurringExpenses ?? [];
  // Dropped with its month and checked against the list, so "Added" is never left standing in another month or once that bill is gone.
  const [last, setLast] = useState<{ monthKey: string; id?: string; added: boolean; text: string }>();
  if (last && last.monthKey !== month.monthKey) setLast(undefined);
  const message = last && bills.some((bill) => bill.id === last.id) === last.added ? last : undefined;
  const categoryId = month.categories.some((c) => c.id === category)
    ? category
    : (month.categories[0]?.id ?? "");
  const remaining = bills.filter(
    (bill) =>
      !month.expenses.some((expense) => expense.recurringId === bill.id),
  );
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!categoryId || !Number.isFinite(Number(amount)) || Number(amount) <= 0)
      return;
    const id = onAdd({ categoryId, amount: Number(amount), day: Number(day), note });
    setLast({ monthKey: month.monthKey, id, added: true, text: `Added ${note.trim() || "Monthly bill"}.` });
    setAmount("");
    setNote("");
  }
  return (
    <details className="bp-repeat">
      <summary>Reuse a plan and recurring bills</summary>
      <div className="bp-repeat-body">
        <p>
          Copy last month’s income, savings target, categories, and recurring
          bills into an empty month. Categories checked for carry forward also
          bring their unused balance.
        </p>
        {/* aria-disabled and not disabled, since a copy switches it off and the button would drop its focus. */}
        <button
          type="button"
          className="bp-link"
          aria-disabled={!canCopyPrevious || undefined}
          onClick={canCopyPrevious ? onCopy : undefined}
        >
          Copy previous month’s plan
        </button>
        {!canCopyPrevious && (
          <p className="bp-storage">
            Needs a saved previous month and an empty plan for this month.
          </p>
        )}
        <h2>Recurring bills</h2>
        <p>
          Save monthly bills here, then record them when ready. Recording counts
          them as spending. A day beyond the month’s end uses its last day.
        </p>
        <form className="bp-repeat-form" onSubmit={submit}>
          <label>
            Bill name
            <input
              ref={nameRef}
              className="bp-field"
              value={note}
              maxLength={140}
              required
              placeholder="Rent"
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <label>
            Bill category
            <select
              className="bp-field"
              value={categoryId}
              onChange={(e) => setCategory(e.target.value)}
            >
              {month.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Bill amount
            <input
              className="bp-field"
              type="number"
              min="0.01"
              step="0.01"
              required
              placeholder="1200"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Day of month
            <input
              className="bp-field"
              type="number"
              min="1"
              max="31"
              required
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          <button className="bp-link" type="submit" disabled={!categoryId}>
            Save recurring bill
          </button>
        </form>
        {/* Keyed to the bill, so two bills with one name are each read out. */}
        <p role="status" className="c97-status bp-repeat-status">{message ? <span key={message.id}>{message.text}</span> : null}</p>
        {bills.length === 0 ? (
          <p>No recurring bills saved for this plan.</p>
        ) : (
          <ul className="bp-repeat-list">
            {bills.map((bill) => (
              <li key={`${month.monthKey}-${bill.id}`}>
                <span>
                  {bill.note || "Monthly bill"} · {formatDollars(bill.amount)} ·
                  day {bill.day}
                  {month.expenses.some((e) => e.recurringId === bill.id)
                    ? " · recorded"
                    : " · not recorded yet"}
                </span>
                <ConfirmRemove
                  name={`recurring bill ${bill.note}`}
                  keepLabel="Cancel"
                  className="bp-link"
                  emptyFocusRef={nameRef}
                  onConfirm={() => {
                    onRemove(bill.id);
                    setLast({ monthKey: month.monthKey, id: bill.id, added: false, text: `Removed ${bill.note || "Monthly bill"}.` });
                  }}
                />
              </li>
            ))}
          </ul>
        )}
        {/* aria-disabled for the same reason, since recording the last bill switches it off. */}
        <button
          className="bp-link"
          type="button"
          aria-disabled={remaining.length === 0 || undefined}
          onClick={remaining.length > 0 ? onRecord : undefined}
        >
          Record this month’s bills
          {remaining.length > 0 ? ` (${remaining.length})` : ""}
        </button>
      </div>
    </details>
  );
}
