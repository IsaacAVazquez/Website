"use client";

import { Plus, X } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ModernButton } from "@/components/ui/ModernButton";
import { toLocalDateKey } from "@/lib/date-formatters";
import { isValidSymbol } from "@/lib/investmentSymbol";
import { getClientInvestmentsIndex } from "@/lib/investmentsClientData";
import type { InvestmentIndexEntry, PortfolioHolding } from "@/types/investment";

interface Props {
  onAdd: (holding: PortfolioHolding) => void;
}

function Field({
  label,
  id,
  ...props
}: { label: string; id: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label htmlFor={id} className="block">
      <span className="block text-xs font-medium text-[var(--c97-ink-2)]" style={{ marginBottom: "var(--c97-sp-0)" }}>{label}</span>
      <input
        id={id}
        name={id}
        className="min-h-[44px] w-full text-sm border-0 border-b border-[var(--c97-ink-2)] bg-[var(--c97-panel)] text-[var(--c97-ink)] placeholder:text-[var(--c97-label)] focus:border-[var(--c97-accent)] transition" style={{ paddingInline: "var(--c97-sp-1)", paddingBlock: "var(--c97-sp-1)" }}
        {...props}
      />
    </label>
  );
}

export function AddStockForm({ onAdd }: Props) {
  const [open, setOpen] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [shares, setShares] = useState("");
  const [cost, setCost] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<"symbol" | "shares" | "cost" | null>(null);
  const [indexEntries, setIndexEntries] = useState<InvestmentIndexEntry[]>([]);
  const [indexError, setIndexError] = useState(false);
  // Closing the form unmounts it, so focus goes back to the toggle.
  const toggleRef = useRef<HTMLButtonElement>(null);

  const supportedSymbols = useMemo(
    () => new Set(indexEntries.map((entry) => entry.symbol)),
    [indexEntries]
  );

  useEffect(() => {
    let active = true;

    getClientInvestmentsIndex()
      .then((index) => {
        if (!active) return;
        setIndexEntries(index.entries ?? []);
        setIndexError(false);
      })
      .catch(() => {
        if (!active) return;
        setIndexEntries([]);
        setIndexError(true);
      });

    return () => {
      active = false;
    };
  }, []);

  function clearError() {
    setError(null);
    setErrorField(null);
  }

  function close() {
    clearError();
    setOpen(false);
    setTimeout(() => toggleRef.current?.focus(), 0);
  }

  function validate(): { field: "symbol" | "shares" | "cost"; message: string } | null {
    const sym = symbol.trim().toUpperCase();
    if (!sym) return { field: "symbol", message: "Symbol is required." };
    if (!isValidSymbol(sym)) return { field: "symbol", message: "Invalid symbol format (e.g. AAPL, BRK-B)." };
    if (indexError) {
      return {
        field: "symbol",
        message: "Ticker coverage could not be checked. Try again in a moment.",
      };
    }
    if (supportedSymbols.size === 0) {
      return {
        field: "symbol",
        message: "Ticker coverage is still loading. Try again in a moment.",
      };
    }
    if (!supportedSymbols.has(sym)) {
      return {
        field: "symbol",
        message: `${sym} wasn't added, since it isn't one of the ${supportedSymbols.size} tickers this tracker covers. The Symbol box suggests them as you type.`,
      };
    }
    const sh = parseFloat(shares);
    if (!shares || isNaN(sh) || sh <= 0) return { field: "shares", message: "Shares must be a positive number." };
    const c = parseFloat(cost);
    if (!cost || isNaN(c) || c <= 0) return { field: "cost", message: "Average cost must be a positive number." };
    return null;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err = validate();
    if (err) { setError(err.message); setErrorField(err.field); return; }

    onAdd({
      symbol: symbol.trim().toUpperCase(),
      shares: parseFloat(shares),
      averageCost: parseFloat(cost),
      ...(date ? { purchaseDate: date } : {}),
    });

    setSymbol("");
    setShares("");
    setCost("");
    setDate("");
    close();
  }

  if (!open) {
    return (
      <ModernButton ref={toggleRef} variant="accent" size="sm" className="w-full" onClick={() => setOpen(true)} ariaLabel="Add holding">
        <Plus size={16} /> Add holding
      </ModernButton>
    );
  }

  return (
    <div role="group" aria-label="Add stock form">
      <div className="flex items-center justify-between" style={{ marginBottom: "var(--c97-sp-1)" }}>
        <h3 className="invest-rail-heading">New position</h3>
        <button
          onClick={close}
          className="text-[var(--c97-label)] hover:text-[var(--c97-ink)] transition min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Close add stock form"
        >
          <X size={18} />
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "var(--c97-sp-1)", marginBottom: "var(--c97-sp-2)" }}>
          <Field
            label="Symbol"
            id="add-symbol"
            value={symbol}
            onChange={(e) => { setSymbol(e.target.value.toUpperCase()); clearError(); }}
            placeholder="AAPL"
            autoFocus
            autoComplete="off"
            list="add-symbol-options"
            aria-invalid={errorField === "symbol" ? true : undefined}
            aria-describedby={errorField === "symbol" ? "add-form-error" : undefined}
          />
          <datalist id="add-symbol-options">
            {indexEntries.map((entry) => (
              <option
                key={entry.symbol}
                value={entry.symbol}
                label={entry.longName !== entry.symbol ? entry.longName : entry.shortName}
              />
            ))}
          </datalist>
          <Field
            label="Shares"
            id="add-shares"
            type="number"
            value={shares}
            onChange={(e) => { setShares(e.target.value); clearError(); }}
            placeholder="10"
            min="0"
            step="any"
            aria-invalid={errorField === "shares" ? true : undefined}
            aria-describedby={errorField === "shares" ? "add-form-error" : undefined}
          />
          <Field
            label="Avg cost ($)"
            id="add-cost"
            type="number"
            value={cost}
            onChange={(e) => { setCost(e.target.value); clearError(); }}
            placeholder="150.00"
            min="0"
            step="any"
            aria-invalid={errorField === "cost" ? true : undefined}
            aria-describedby={errorField === "cost" ? "add-form-error" : undefined}
          />
          {/* Both columns, so the browser's date hint is not cut off in the rail. */}
          <div className="sm:col-span-2">
            <Field
              label="Purchase date (optional)"
              id="add-date"
              type="date"
              max={toLocalDateKey(new Date())}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <p id="add-form-error" role="alert" className="text-xs text-[var(--c97-negative)]" style={{ marginBottom: "var(--c97-sp-2)" }}>
            {error}
          </p>
        )}

        <div className="flex flex-wrap" style={{ gap: "var(--c97-sp-1)" }}>
          <ModernButton type="submit" variant="accent" size="sm" ariaLabel="Add position">
            <Plus size={14} /> Add position
          </ModernButton>
          <ModernButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={close}
            ariaLabel="Cancel"
          >
            Cancel
          </ModernButton>
        </div>
      </form>
    </div>
  );
}
