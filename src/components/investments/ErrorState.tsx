"use client";

import { Info, RefreshCw, TriangleAlert } from "lucide-react";
import { ModernButton } from "@/components/ui/ModernButton";

interface ErrorStateProps {
  message: string;
  isNotFetched?: boolean;
  onRetry?: () => void;
}

export function ErrorState({ message, isNotFetched, onRetry }: ErrorStateProps) {
  return (
    // Polite rather than an alert: several research panels can fail at once
    // (offline, say), and a burst of assertive announcements helps no one.
    <div role="status" className="flex flex-col items-center justify-center text-center" style={{ gap: "var(--c97-sp-1)", paddingBlock: "var(--c97-sp-3)" }}>
      {isNotFetched ? (
        <Info
          size={32}
          style={{ color: "var(--c97-label)" }}
          aria-hidden="true"
        />
      ) : (
        <TriangleAlert
          size={32}
          style={{ color: "var(--c97-negative)" }}
          aria-hidden="true"
        />
      )}

      <p
        className="text-sm max-w-xs"
        style={{ color: isNotFetched ? "var(--c97-label)" : "var(--c97-negative)" }}
      >
        {message}
      </p>

      {onRetry && (
        <ModernButton
          variant="outline"
          size="sm"
          onClick={(event) => {
            // The button goes as the retry starts, so focus moves to the panel around it, which stays.
            // It can take focus only until the next press in it, or that click and then a key would ring all of it.
            const panel = event.currentTarget.closest<HTMLElement>('[role="tabpanel"], #research-section');
            if (panel) {
              panel.tabIndex = -1;
              panel.focus({ preventScroll: true });
              panel.addEventListener("pointerdown", () => panel.removeAttribute("tabindex"), { once: true });
            }
            onRetry();
          }}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Retry
        </ModernButton>
      )}
    </div>
  );
}
