import { useEffect, useRef, type RefObject } from "react";

const MODAL_FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [role="tab"], [tabindex]:not([tabindex="-1"])';

/*
 * Safari doesn't focus a button on a click or a tap. It focuses the nearest
 * focusable element around it, such as the page's main or a scrolling table,
 * so that is what `document.activeElement` names when the panel opens. The
 * last pressed control is kept here for that case. A key press clears it,
 * since a panel opened from the keyboard has its opener focused already.
 */
const PRESSABLE = 'a[href], button, summary, [role="button"], [role="tab"]';
let pressed: Element | null = null;
if (typeof document !== "undefined") {
  document.addEventListener(
    "click",
    (event) => {
      pressed = event.target instanceof Element ? event.target.closest(PRESSABLE) : null;
    },
    true,
  );
  document.addEventListener(
    "keydown",
    () => {
      pressed = null;
    },
    true,
  );
}

/**
 * Modal behavior for a panel that stays a plain element rather than a native
 * `<dialog>`, so the caller controls mount, focus, and scroll. While `open`, focus
 * moves into the panel (or `initialFocusRef`), Tab and Shift+Tab wrap inside
 * it, Escape calls `onClose`, and the page behind stops scrolling unless
 * `lockScroll` is false. On close, focus goes back to whatever opened it, unless
 * the caller already moved it somewhere outside the panel. A change to
 * `resetKey` while open (a different club or launch in the same drawer) restarts
 * the trap, so focus moves into the new content.
 *
 * `onClose` is read through a ref, so a parent that passes a fresh arrow on
 * every render does not restart the trap and throw focus back to the panel.
 */
export function useModal(
  panelRef: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
  {
    initialFocusRef,
    lockScroll = true,
    resetKey,
  }: { initialFocusRef?: RefObject<HTMLElement | null>; lockScroll?: boolean; resetKey?: unknown } = {},
) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    // An SVG button (a ladder chart marker) is an SVGElement, and it has to get focus back too.
    const active = document.activeElement;
    const opened = pressed && active !== pressed && active?.contains(pressed) ? pressed : active;
    const opener = opened instanceof HTMLElement || opened instanceof SVGElement ? opened : null;
    const openedPanel = panelRef.current;
    (initialFocusRef?.current ?? openedPanel)?.focus();
    const previousOverflow = document.body.style.overflow;
    if (lockScroll) document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      const panel = panelRef.current;
      if (event.key !== "Tab" || !panel) return;

      // A roving tablist parks its unselected tabs at tabindex -1, out of the
      // Tab order, so the trap must not wrap onto one of them.
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(MODAL_FOCUSABLE)).filter(
        (element) => element.getAttribute("tabindex") !== "-1",
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      // Focus on the panel itself, or somewhere outside it, wraps from either end.
      const loose = !active || active === panel || !panel.contains(active);

      if (event.shiftKey && (loose || active === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (loose || active === last)) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (lockScroll) document.body.style.overflow = previousOverflow;
      const current = document.activeElement;
      // A press on Close in Safari, or on the dark area beside the panel, leaves focus on something around
      // the opener, such as the page's main, and nobody chose to go there.
      const focusIsLoose = !current || current.contains(opener) || Boolean(openedPanel?.contains(current));
      // A page that couldn't scroll still has the opener where it was, and Firefox would move to center it.
      if (focusIsLoose && opener && opener !== document.body && document.contains(opener)) {
        opener.focus({ preventScroll: lockScroll });
      }
    };
  }, [open, panelRef, initialFocusRef, lockScroll, resetKey]);
}
