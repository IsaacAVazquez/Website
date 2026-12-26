"use client";

import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";
import { isSecondPress } from "@/lib/doublePress";

/**
 * A removed row takes its focused button with it, so focus moves to the next
 * item's first control, the previous item's at the end, or the fallback once
 * the list is empty. A neighbour that is asking too gets its keep button, so
 * one more Enter can't delete it.
 */
export function focusNeighbour(item: Element | null, fallback: HTMLElement | null) {
  const sibling = item?.nextElementSibling ?? item?.previousElementSibling;
  let next =
    sibling?.querySelector<HTMLElement>("[data-keep]") ??
    sibling?.querySelector<HTMLElement>(":is(a[href], button, input, select, summary, textarea):not(:disabled)") ??
    fallback;
  // Safari gives a tapped button no focus, and an iPhone opens a menu that is handed focus after a tap, so
  // there the section's heading takes it and the page stays at the list.
  const preventScroll = next instanceof HTMLSelectElement && !(document.activeElement instanceof HTMLButtonElement);
  if (preventScroll) {
    next = next?.closest("section")?.querySelector("h2") ?? null;
    if (next) next.tabIndex = -1;
  }
  next?.focus({ preventScroll });
}

interface ConfirmRemoveProps
  extends Pick<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "disabled" | "aria-describedby"> {
  /** What goes, for the spoken name, as in "Remove Audit plan". */
  name: string;
  onConfirm: () => void;
  /** The resting words. "Delete" asks with "Confirm delete". */
  label?: string;
  /** Prints the name after the words too, where nothing beside the button shows it. */
  printName?: boolean;
  /** Printed in place of the resting words when the button is only an icon. */
  icon?: ReactNode;
  keepLabel?: string;
  /** The class of the two buttons that ask, where they need more room than the resting one. */
  askClassName?: string;
  /** The row that goes with the button, as a selector for its closest ancestor. */
  row?: string;
  /** Where focus lands when no row is left. */
  emptyFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * A remove button that asks first. The first press swaps in a confirm button
 * and a keep button and moves focus to the keep one, so a second press can't
 * delete by accident, and keeping hands focus back. After a confirm, focus
 * goes to the neighbouring row.
 */
export function ConfirmRemove({
  name,
  onConfirm,
  label = "Remove",
  printName = false,
  icon,
  keepLabel = "Keep it",
  className,
  askClassName = className,
  row = "li, tr",
  emptyFocusRef,
  ...rest
}: ConfirmRemoveProps) {
  const [asking, setAsking] = useState(false);
  const mainRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (asking) keepRef.current?.focus();
  }, [asking]);

  const words = asking ? `Confirm ${label.toLowerCase()}` : label;
  const spoken = `${words} ${name}`;

  return (
    <>
      <button
        {...rest}
        ref={mainRef}
        type="button"
        className={asking ? askClassName : className}
        aria-label={spoken}
        onClick={(event) => {
          if (!asking) {
            setAsking(true);
            return;
          }
          // The second half of a double click or a double tap lands on the confirm button. Safari has
          // taken focus off the keep button by then, so it goes back.
          if (isSecondPress(event)) {
            keepRef.current?.focus();
            return;
          }
          focusNeighbour(event.currentTarget.closest(row), emptyFocusRef?.current ?? null);
          setAsking(false);
          onConfirm();
        }}
      >
        {icon && !asking ? icon : printName ? spoken : words}
      </button>
      {asking ? (
        <button
          ref={keepRef}
          type="button"
          data-keep=""
          className={askClassName}
          onClick={(event) => {
            // That second half lands here where the pair is wider than the one button was.
            if (isSecondPress(event)) {
              event.currentTarget.focus();
              return;
            }
            setAsking(false);
            mainRef.current?.focus();
          }}
        >
          {keepLabel}
        </button>
      ) : null}
    </>
  );
}
