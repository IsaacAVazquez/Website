"use client";

import { trackToolAction } from "@/lib/analytics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  projectCore,
  computeLevers,
  createDefaultPlan,
  type AllocationInput,
  type LeverEffect,
  type LumpyExpense,
  type OtherIncomeInput,
  type RetirementAccountInput,
  type RetirementAssumptions,
  type RetirementPlanInput,
  type RetirementResult,
} from "@/lib/retirement";
import { decodeRetirementPlan } from "@/lib/retirement/persistence";
import {
  readValidatedBrowserStorage,
  removeBrowserStorageString,
  subscribeBrowserStorage,
  writeBrowserStorageJson,
  type PersistenceStatus,
} from "@/lib/browserStorage";
import { useLocalStoragePersistenceStatus } from "@/hooks/useLocalStorageString";
import { DISPLAY_TIME_ZONE } from "@/lib/date-formatters";

const STORAGE_KEY = "retirement_plan";
const STORAGE_VERSION = 1;
const RECOMPUTE_DEBOUNCE_MS = 200;

const CURRENT_YEAR_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: DISPLAY_TIME_ZONE,
  year: "numeric",
});

/**
 * The projection engine runs synchronously during render (including SSR), so
 * an unpinned `new Date().getFullYear()` would size "this year" off whichever
 * system zone happened to render that pass — UTC on the server, whatever a
 * visitor's browser reports on the client — and disagree for everyone near a
 * New Year's boundary, mismatching the entire hydrated projection.
 */
function getCurrentYear(): number {
  return Number(CURRENT_YEAR_FORMATTER.format(new Date()));
}

interface StoredPlan {
  version: number;
  plan: RetirementPlanInput;
}

/** Optional values used to seed a *fresh* plan from the user's portfolio. */
export interface RetirementSeed {
  portfolioValue?: number;
}

function safeWrite(plan: RetirementPlanInput): void {
  const payload: StoredPlan = { version: STORAGE_VERSION, plan };
  writeBrowserStorageJson(STORAGE_KEY, payload);
}

function loadPlan(): RetirementPlanInput | null {
  return readValidatedBrowserStorage<RetirementPlanInput | null>(
    STORAGE_KEY,
    (value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
      const stored = value as Partial<StoredPlan>;
      if (stored.version !== STORAGE_VERSION) return undefined;
      return decodeRetirementPlan(stored.plan);
    },
    () => null,
  ).value;
}

function seedFreshPlan(seed?: RetirementSeed): RetirementPlanInput {
  const plan = createDefaultPlan();
  if (seed?.portfolioValue && seed.portfolioValue > 0) {
    // A brokerage portfolio is a taxable account; pre-fill it as a starting point.
    plan.accounts = [
      { id: "portfolio", type: "taxable", balance: Math.round(seed.portfolioValue), annualContribution: 0, employerMatch: 0 },
      ...plan.accounts.map((a) => ({ ...a, balance: 0 })),
    ];
  }
  return plan;
}

/** The levers, and the plan they were worked out for. */
interface LeverState {
  plan: RetirementPlanInput | null;
  levers: LeverEffect[];
}

function leversFor(plan: RetirementPlanInput, baseSuccessRate?: number): LeverState {
  try {
    return { plan, levers: computeLevers(plan, getCurrentYear(), baseSuccessRate) };
  } catch {
    return { plan, levers: [] };
  }
}

let accountCounter = 0;
function nextAccountId(): string {
  accountCounter += 1;
  return `acct-${Date.now()}-${accountCounter}`;
}

export interface UseRetirementPlanReturn {
  plan: RetirementPlanInput;
  result: RetirementResult | null;
  ready: boolean;
  /** True while the (debounced) projection catches up to the latest inputs. */
  isComputing: boolean;
  /** True when the engine failed on the current inputs (not just still computing). */
  hasError: boolean;
  persistenceStatus: PersistenceStatus;
  /**
   * True while the plan is still the seeded example rather than anything the
   * visitor entered. The engine computes a full verdict on the default plan,
   * so without this the planner told a first-time visitor their money runs out
   * at 79 under a panel captioned "Your numbers", about figures they had never
   * seen. Goes false on the first edit and when a stored plan is hydrated.
   */
  isSampleScenario: boolean;
  updatePlan: (updates: Partial<RetirementPlanInput>) => void;
  updateAssumptions: (updates: Partial<RetirementAssumptions>) => void;
  updateAllocation: (updates: Partial<AllocationInput>) => void;
  updateOtherIncome: (updates: Partial<OtherIncomeInput>) => void;
  addAccount: () => void;
  updateAccount: (id: string, updates: Partial<RetirementAccountInput>) => void;
  removeAccount: (id: string) => void;
  addLumpyExpense: () => void;
  updateLumpyExpense: (id: string, updates: Partial<LumpyExpense>) => void;
  removeLumpyExpense: (id: string) => void;
  applyPortfolioBalance: (value: number) => void;
  reset: () => void;
}

/**
 * `enabled` holds the projection back. The planner passes false until its
 * inputs or results are on screen, because it is the last section on the
 * investments page and the work is wasted on a visitor who never gets there.
 * The plan still hydrates and persists while disabled. A print runs the
 * projection whatever `enabled` says, since a page that is printed without
 * being scrolled never brings the section on screen.
 */
export function useRetirementPlan(
  seed?: RetirementSeed,
  enabled = true,
): UseRetirementPlanReturn {
  const persistenceStatus = useLocalStoragePersistenceStatus(STORAGE_KEY);
  const [plan, setPlan] = useState<RetirementPlanInput>(() => createDefaultPlan());
  const [debouncedPlan, setDebouncedPlan] = useState<RetirementPlanInput>(plan);
  const [ready, setReady] = useState(false);
  const [isSampleScenario, setIsSampleScenario] = useState(true);
  const seedRef = useRef(seed);
  const planRef = useRef(plan);

  // Keep the latest seed in a ref for reset(), updated after render.
  useEffect(() => {
    seedRef.current = seed;
  });

  // Hydrate from localStorage on mount (SSR-safe — must run in an effect).
  useEffect(() => {
    const stored = loadPlan();
    const initial = stored ?? seedFreshPlan(seedRef.current);
    planRef.current = initial;
    setPlan(initial);
    setDebouncedPlan(initial);
    // A stored plan means this visitor has used the planner before, so the
    // figures are theirs even though no edit has happened in this session.
    if (stored) setIsSampleScenario(false);
    setReady(true);
    return subscribeBrowserStorage(STORAGE_KEY, () => {
      const saved = loadPlan();
      const next = saved ?? seedFreshPlan(seedRef.current);
      planRef.current = next;
      setPlan(next);
      setIsSampleScenario(saved === null);
    });
  }, []);

  // Every visitor-driven mutation goes through this rather than setPlan, so the
  // sample flag flips on the first real edit. Hydrate and reset call setPlan
  // directly, so neither is mistaken for the visitor entering something.
  const editPlan = useCallback(
    (updater: React.SetStateAction<RetirementPlanInput>) => {
      trackToolAction({ tool_name: "retirement_planner", action: "input_edit" });
      const current = loadPlan() ?? planRef.current;
      const edited = typeof updater === "function" ? updater(current) : updater;
      // The next edit starts from the decoded save, so decode now. A clamp the
      // edit causes in another field (retirement age lifted above a raised
      // current age) then shows on this edit, not without notice on the next.
      const next = decodeRetirementPlan(edited) ?? edited;
      safeWrite(next);
      planRef.current = next;
      setIsSampleScenario(false);
      setPlan(next);
    },
    [],
  );

  // Debounce the projection; edits persist synchronously against the latest save.
  useEffect(() => {
    if (!ready) return;
    const handle = setTimeout(() => setDebouncedPlan(plan), RECOMPUTE_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [plan, ready]);

  // A print turns the projection on by itself and it stays on. The browser
  // lays the page out where it stands, so nothing scrolls the planner into
  // view and the caller's observer never reports it.
  const [printRequested, setPrintRequested] = useState(false);
  const active = enabled || printRequested;

  // Fast path — verdict, chart, and assumptions paint immediately. An engine
  // failure must be distinguishable from "still computing", or the UI shows a
  // permanent loading state.
  const { core, hasError } = useMemo(() => {
    if (!ready || !active) return { core: null, hasError: false };
    try {
      return { core: projectCore(debouncedPlan, getCurrentYear()), hasError: false };
    } catch {
      return { core: null, hasError: true };
    }
  }, [debouncedPlan, ready, active]);

  // Heavier lever sensitivity runs in a worker once the core has painted. It is
  // up to 27 more Monte Carlo passes, and on the main thread a key pressed during
  // them waited over a second with the processor slowed four times. We track
  // which plan the levers belong to so "computing" can be derived (no synchronous
  // setState in the effect body).
  const [leverState, setLeverState] = useState<LeverState>({ plan: null, levers: [] });
  const leversReady = leverState.plan === debouncedPlan;

  useEffect(() => {
    // A print has already run the search for this plan by the time it turns
    // the projection on, so there is nothing left to defer. While an edit is
    // settling this plan is about to be replaced, so there is no search for it.
    if (!core || leversReady || debouncedPlan !== plan) return;
    // core was projected from debouncedPlan, so its success rate is the baseline.
    const baseSuccessRate = core.monteCarlo.successRate;
    let handle: ReturnType<typeof setTimeout> | undefined;
    const searchHere = () => {
      handle = setTimeout(() => setLeverState(leversFor(debouncedPlan, baseSuccessRate)), 0);
    };
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL("../lib/retirement/levers.worker.ts", import.meta.url));
      worker.onmessage = (event: MessageEvent<LeverEffect[]>) =>
        setLeverState({ plan: debouncedPlan, levers: event.data });
      worker.onerror = searchHere;
      worker.postMessage([debouncedPlan, getCurrentYear(), baseSuccessRate]);
    } catch {
      // A browser without workers blocks for the length of the search instead.
      searchHere();
    }
    // The next edit ends the search, so an old answer can't land after it.
    return () => {
      clearTimeout(handle);
      worker?.terminate();
    };
  }, [plan, debouncedPlan, core, leversReady]);

  // The browser lays the print out as soon as this handler returns. A state
  // change on its own renders in a later task and a worker answers in a later
  // one still, so the search runs here and the change is flushed.
  useEffect(() => {
    if (!ready) return;
    const handleBeforePrint = () => {
      const printable = leverState.plan === plan ? leverState : leversFor(plan);
      flushSync(() => {
        setDebouncedPlan(plan);
        setPrintRequested(true);
        setLeverState(printable);
      });
    };
    window.addEventListener("beforeprint", handleBeforePrint);
    return () => window.removeEventListener("beforeprint", handleBeforePrint);
  }, [ready, plan, leverState]);

  const result = useMemo<RetirementResult | null>(() => {
    if (!core) return null;
    const levers = leverState.plan === debouncedPlan ? leverState.levers : [];
    return { ...core, levers };
  }, [core, leverState, debouncedPlan]);

  // Nothing is computing while the projection is held back.
  const isComputing =
    active && ready && !hasError && (debouncedPlan !== plan || !leversReady);

  // ─── Mutators ──────────────────────────────────────────────────────────────

  const updatePlan = useCallback((updates: Partial<RetirementPlanInput>) => {
    editPlan((prev) => ({ ...prev, ...updates }));
  }, [editPlan]);

  const updateAssumptions = useCallback((updates: Partial<RetirementAssumptions>) => {
    editPlan((prev) => ({ ...prev, assumptions: { ...prev.assumptions, ...updates } }));
  }, [editPlan]);

  const updateAllocation = useCallback((updates: Partial<AllocationInput>) => {
    editPlan((prev) => ({ ...prev, allocation: { ...prev.allocation, ...updates } }));
  }, [editPlan]);

  const updateOtherIncome = useCallback((updates: Partial<OtherIncomeInput>) => {
    editPlan((prev) => ({ ...prev, otherIncome: { ...prev.otherIncome, ...updates } }));
  }, [editPlan]);

  const addAccount = useCallback(() => {
    editPlan((prev) => ({
      ...prev,
      accounts: [
        ...prev.accounts,
        { id: nextAccountId(), type: "taxable", balance: 0, annualContribution: 0, employerMatch: 0 },
      ],
    }));
  }, [editPlan]);

  const updateAccount = useCallback((id: string, updates: Partial<RetirementAccountInput>) => {
    editPlan((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...updates } : a)),
    }));
  }, [editPlan]);

  const removeAccount = useCallback((id: string) => {
    editPlan((prev) => ({ ...prev, accounts: prev.accounts.filter((a) => a.id !== id) }));
  }, [editPlan]);

  const addLumpyExpense = useCallback(() => {
    editPlan((prev) => ({
      ...prev,
      lumpyExpenses: [
        ...prev.lumpyExpenses,
        { id: nextAccountId(), label: "One-time expense", amount: 10000, age: prev.retirementAge + 5 },
      ],
    }));
  }, [editPlan]);

  const updateLumpyExpense = useCallback((id: string, updates: Partial<LumpyExpense>) => {
    editPlan((prev) => ({
      ...prev,
      lumpyExpenses: prev.lumpyExpenses.map((e) => (e.id === id ? { ...e, ...updates } : e)),
    }));
  }, [editPlan]);

  const removeLumpyExpense = useCallback((id: string) => {
    editPlan((prev) => ({ ...prev, lumpyExpenses: prev.lumpyExpenses.filter((e) => e.id !== id) }));
  }, [editPlan]);

  const applyPortfolioBalance = useCallback((value: number) => {
    editPlan((prev) => {
      if (prev.accounts.length === 0) {
        return {
          ...prev,
          accounts: [
            { id: "portfolio", type: "taxable", balance: Math.round(value), annualContribution: 0, employerMatch: 0 },
          ],
        };
      }
      return {
        ...prev,
        accounts: prev.accounts.map((a, i) => (i === 0 ? { ...a, balance: Math.round(value) } : a)),
      };
    });
  }, [editPlan]);

  const reset = useCallback(() => {
    trackToolAction({ tool_name: "retirement_planner", action: "reset" });
    const fresh = seedFreshPlan(seedRef.current);
    removeBrowserStorageString(STORAGE_KEY);
    planRef.current = fresh;
    setPlan(fresh);
    setDebouncedPlan(fresh);
    // Reset puts the seeded example back, so the verdict stops being theirs.
    setIsSampleScenario(true);
  }, []);

  return {
    plan,
    result,
    ready,
    isComputing,
    hasError,
    persistenceStatus,
    isSampleScenario,
    updatePlan,
    updateAssumptions,
    updateAllocation,
    updateOtherIncome,
    addAccount,
    updateAccount,
    removeAccount,
    addLumpyExpense,
    updateLumpyExpense,
    removeLumpyExpense,
    applyPortfolioBalance,
    reset,
  };
}
