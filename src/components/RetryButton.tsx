import type { ReactNode } from "react";

/**
 * Asks again for something that failed to load. The press takes the notice and this button off the page,
 * so focus moves first to the closest element around it with a tabindex of -1, such as the dialog in a
 * drawer. Where only `main` has one, focus is left alone, so the next Tab goes on from this place.
 */
export function RetryButton({
  onRetry,
  className,
  children = "Try again",
}: {
  onRetry: () => void;
  className: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={(event) => {
        event.currentTarget.closest<HTMLElement>('[tabindex="-1"]:not(main)')?.focus({ preventScroll: true });
        onRetry();
      }}
    >
      {children}
    </button>
  );
}
