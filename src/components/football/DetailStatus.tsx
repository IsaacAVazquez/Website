"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

/**
 * The line a detail panel prints while its request runs or after it fails,
 * with a Try again button beside a failure. Render it for as long as the panel
 * is open, so the live region is in the page before its text changes.
 *
 * The button keeps its place, and its focus, while a new request runs, whether
 * a press or the page's own refresh sent it. When that request works the button
 * goes, and focus moves to `focusRef`, or without one to the closest element
 * around it with a tabindex of -1, which is the dialog in a drawer and the board
 * on Bay Area Transit.
 */
export function DetailStatus({
  isLoading,
  loadingText,
  error,
  onRetry,
  retryLabel = "Try again",
  focusRef,
  className,
  style,
}: {
  isLoading: boolean;
  loadingText: string;
  error: string | null;
  onRetry: () => void;
  /** Names what is asked for again, where a page can show more than one of these. */
  retryLabel?: string;
  focusRef?: RefObject<HTMLElement | null>;
  /** Both apply only while there is text, so an idle line takes no room. */
  className?: string;
  style?: CSSProperties;
}) {
  const lineRef = useRef<HTMLParagraphElement>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!retrying || isLoading || error) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the new request has worked
    setRetrying(false);
    if (document.activeElement === document.body) {
      const target = focusRef?.current ?? lineRef.current?.closest<HTMLElement>('[tabindex="-1"]');
      target?.focus({ preventScroll: true });
    }
  }, [retrying, isLoading, error, focusRef]);

  const text = isLoading ? loadingText : error;

  return (
    <p
      ref={lineRef}
      className={text ? className : undefined}
      style={text ? { display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: "var(--c97-sp-1)", ...style } : undefined}
    >
      <span role="status">{text}</span>
      {error || (retrying && isLoading) ? (
        <button
          type="button"
          className="c97-btn-ghost"
          aria-disabled={isLoading || undefined}
          onFocus={() => setRetrying(true)}
          onClick={() => {
            if (isLoading) return;
            setRetrying(true);
            onRetry();
          }}
        >
          {retryLabel}
        </button>
      ) : null}
    </p>
  );
}
