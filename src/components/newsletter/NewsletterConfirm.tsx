"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { trackNewsletterSubscribe } from "@/lib/analytics";

declare global {
  interface Window {
    /** Set by the inline script on /newsletter/confirm, from the link's fragment. */
    __newsletterToken?: string;
  }
}

type ConfirmState = "idle" | "submitting" | "success" | "error" | "refused";

// Pasting a link into the tab that already shows this page changes only the
// fragment, so the page loads again to let the inline script take the token.
function subscribe() {
  const onHashChange = () => {
    if (window.location.hash.startsWith("#token=")) window.location.reload();
  };
  window.addEventListener("hashchange", onHashChange);
  return () => window.removeEventListener("hashchange", onHashChange);
}

// The button leaves the page with the last answer, so focus moves to the answer.
const focusOnMount = (node: HTMLElement | null) => node?.focus();

export function NewsletterConfirm() {
  // null on the server and during hydration, "" when the link had no token.
  const token = useSyncExternalStore<string | null>(
    subscribe,
    () => window.__newsletterToken ?? "",
    () => null
  );
  const [state, setState] = useState<ConfirmState>("idle");
  const [message, setMessage] = useState("");

  async function confirm() {
    if (state === "submitting") return;
    setState("submitting");
    setMessage("");

    try {
      const response = await fetch("/api/newsletter/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        message?: string;
        source?: string;
      };
      if (!response.ok || !payload.success) {
        setState(response.status === 400 ? "refused" : "error");
        setMessage(payload.message || "I could not save that signup. Please try again.");
        return;
      }
      setState("success");
      setMessage(payload.message || "You are on the list.");
      trackNewsletterSubscribe({ signup_location: payload.source ?? "unknown" });
    } catch {
      setState("error");
      setMessage("I could not save that signup. Please try again.");
    }
  }

  if (state === "success") {
    return (
      <div
        role="status"
        tabIndex={-1}
        ref={focusOnMount}
        style={{ display: "grid", gap: "var(--c97-sp-1)" }}
      >
        <p className="c97-prose" style={{ color: "var(--c97-positive)" }}>
          {message}
        </p>
        <p className="c97-prose" style={{ color: "var(--c97-ink-2)" }}>
          Thanks for signing up. I will only send something when I have a build or finding worth
          sharing.
        </p>
      </div>
    );
  }

  const signUpAgain = (
    <>
      You can also{" "}
      <Link href="/agent-build-index" className="c97-link">
        sign up again
      </Link>{" "}
      and I will send you a new one.
    </>
  );

  if (state === "refused") {
    return (
      <p role="alert" tabIndex={-1} ref={focusOnMount} className="c97-prose">
        {message} {signUpAgain}
      </p>
    );
  }

  // Also what a reload shows, since the token left the address bar.
  if (token === "") {
    return (
      <p role="status" className="c97-prose">
        If you already pressed the button and saw that you are on the list, you are done, and there
        is nothing left to do here. If you haven&apos;t yet, open the link from the confirmation
        email again. {signUpAgain}
      </p>
    );
  }

  return (
    <div style={{ display: "grid", gap: "var(--c97-sp-2)", justifyItems: "start" }}>
      <button
        type="button"
        className="c97-btn"
        onClick={confirm}
        disabled={token === null}
        aria-disabled={state === "submitting" || undefined}
        style={{ cursor: state === "submitting" ? "wait" : undefined }}
      >
        {state === "submitting" ? "Confirming…" : "Confirm my signup"}
      </button>
      <noscript>
        <p className="c97-prose">This button needs JavaScript turned on to work.</p>
      </noscript>
      {state === "error" ? (
        <p role="alert" className="c97-prose" style={{ color: "var(--c97-negative)" }}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
