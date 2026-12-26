import { useState, type RefObject } from "react";
import { flushSync } from "react-dom";

interface OpenForm<T> {
  /** The saved record on the form, or an empty string for a new one. */
  recordId: string;
  draft: T;
  /** The draft as it was opened, which tells typing from what was already saved. */
  opened: T;
  /** Another tab removed the record, so what's here is a new one and the form should say so. */
  gone?: boolean;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const formOn = <T>(recordId: string, draft: T): OpenForm<T> => ({ recordId, draft, opened: draft });

/** What an edit saves, meaning the fields changed on the form over the record as another tab may have left it. */
export function mergeTyping<T extends object>({ draft, opened }: { draft: T; opened: T }, latest: T): T {
  const merged = { ...latest };
  for (const key of Object.keys(draft) as (keyof T)[]) {
    if (!same(draft[key], opened[key])) merged[key] = draft[key];
  }
  return merged;
}

/**
 * One form that adds records and edits saved ones. When another record takes the form, typing that
 * wasn't saved is set aside, and it comes back once that record is saved or canceled.
 *
 * A press of Save or Cancel changes what the next press would save. So a second Enter finds focus on
 * the heading, and the two buttons turn a double click or a double tap away (`doublePress.ts`).
 */
export function useSharedForm<T extends object>({
  noun,
  blank,
  say,
  headingRef,
}: {
  /** What the lines below call one record, such as "tasting". */
  noun: string;
  blank: () => T;
  say: (line: string) => void;
  headingRef: RefObject<HTMLElement | null>;
}) {
  const [form, setForm] = useState(() => formOn("", blank()));
  const [held, setHeld] = useState<OpenForm<T>[]>([]);
  const typed = !same(form.draft, form.opened);
  const heldLine = `The ${noun} you were typing comes back once this one is saved or canceled.`;
  const backLine = `The ${noun} you were typing is back in the form.`;

  function sayLines(...lines: (string | false)[]) {
    const text = lines.filter(Boolean).join(" ");
    if (text) say(text);
  }

  /** Shows the last typing that was set aside, or `next` when there is none. */
  function giveBack(waiting: OpenForm<T>[], next: T) {
    setHeld(waiting.slice(0, -1));
    setForm(waiting.at(-1) ?? formOn("", next));
  }

  return {
    ...form,
    typed,
    /** Printed by the form while typing is set aside. */
    heldLine: held.length > 0 ? heldLine : "",
    /** Whether Cancel has anything to drop or to give back. A new record on its own has no Cancel. */
    canCancel: form.recordId !== "" || form.gone === true || held.length > 0,

    patch(change: Partial<T>) {
      setForm((current) => ({ ...current, draft: { ...current.draft, ...change } }));
    },

    /** Changes what the form started from, such as its day, so that it doesn't count as typing. */
    rebase(change: Partial<T>) {
      setForm((current) => ({
        ...current,
        draft: { ...current.draft, ...change },
        opened: { ...current.opened, ...change },
      }));
    },

    /** Puts a record on the form, along with what was typed on it if that was set aside. */
    open(recordId: string, draft: T, message = "") {
      if (recordId === form.recordId) {
        // Already open, so typing stays. An untouched form takes the record as it is now.
        if (!typed) setForm(formOn(recordId, draft));
        return;
      }
      const mine = held.find((item) => item.recordId === recordId);
      const others = held.filter((item) => item !== mine);
      setHeld(typed ? [...others, form] : others);
      setForm(mine ?? formOn(recordId, draft));
      sayLines(message, typed ? heldLine : mine !== undefined && backLine);
    },

    /** After Save or Cancel. Says whether typing came back, in which case focus has moved to the heading. */
    close(message = "", next = blank()) {
      const back = held.length > 0;
      // flushSync so the heading names the right form, in the right place, before focus goes to it.
      flushSync(() => giveBack(held, next));
      sayLines(message, back && backLine);
      if (back) headingRef.current?.focus();
      return back;
    },

    /** Another tab removed the record, so what's on the form stays there as a new one that started from `opened`. */
    detach(opened = blank()) {
      flushSync(() => setForm({ ...form, recordId: "", opened, gone: true }));
      headingRef.current?.focus();
    },

    /**
     * The saved records are out of reach, as when another trip opens, so typing stays as new ones.
     * An untouched form takes `change`, and so does one that's blank apart from those fields.
     */
    release(change: Partial<T> = {}) {
      const asNew = ({ draft, opened }: OpenForm<T>): OpenForm<T> => {
        const next = { ...draft, ...change };
        return same(draft, opened) || same(next, { ...blank(), ...change }) ? formOn("", next) : { recordId: "", draft, opened };
      };
      setForm(asNew);
      setHeld((current) => current.map(asNew));
    },

    /** The record was removed here, and what was typed on it goes too. */
    forget(recordId: string, message = "") {
      const others = held.filter((item) => item.recordId !== recordId);
      const back = form.recordId === recordId && others.length > 0;
      if (form.recordId === recordId) giveBack(others, blank());
      else setHeld(others);
      sayLines(message, back && backLine);
    },

    /** Empties the form and drops what was set aside, along with the line that promised it back. */
    reset() {
      say("");
      setHeld([]);
      setForm(formOn("", blank()));
    },
  };
}
