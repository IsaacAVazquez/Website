"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { useIsClient } from "@/hooks/useIsClient";

type NewsletterSource = "writing" | "agent_build_index";

interface NewsletterSignupProps {
  source: NewsletterSource;
}

type SubmitState = "idle" | "submitting" | "success" | "error";

// The form leaves the page once it is sent, so focus moves to the answer.
const focusOnMount = (node: HTMLElement | null) => node?.focus();

export function NewsletterSignup({ source }: NewsletterSignupProps) {
  const [state, setState] = useState<SubmitState>("idle");
  const [message, setMessage] = useState("");
  // Before the scripts run, a sent form would put the address in the page's own URL. While its
  // button is disabled, a form sends for neither a press nor Enter in the field.
  const ready = useIsClient();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "submitting") return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    setState("submitting");
    setMessage("");

    const response = await fetch("/api/newsletter/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: formData.get("email"),
        company: formData.get("company"),
        source,
      }),
    }).catch(() => null);
    const payload: { success?: boolean; message?: string } | null =
      response && (await response.json().catch(() => null));

    if (!response?.ok || !payload?.success) {
      setState("error");
      // Only the route's own message can say what went wrong. The browser's words for a dropped connection can't.
      setMessage(payload?.message || "I could not save that signup. Please try again.");
      return;
    }

    form.reset();
    setState("success");
    setMessage(payload.message || "Check your inbox for an email from me.");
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
          I will only send something when I have a build or finding worth
          sharing.
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Email newsletter signup"
      style={{ display: "grid", gap: "var(--c97-sp-2)" }}
    >
      <div className="sr-only" aria-hidden="true">
        <label htmlFor={`company-${source}`}>Company</label>
        <input
          id={`company-${source}`}
          name="company"
          type="text"
          tabIndex={-1}
          autoComplete="off"
        />
      </div>
      <div style={{ display: "grid", gap: "var(--c97-sp-1)" }}>
        <label className="c97-kicker" htmlFor={`newsletter-email-${source}`}>
          Email address
        </label>
        <input
          id={`newsletter-email-${source}`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          readOnly={state === "submitting"}
          aria-invalid={state === "error" || undefined}
          aria-describedby={state === "error" ? `newsletter-error-${source}` : undefined}
          className="c97-field"
          style={{ cursor: state === "submitting" ? "wait" : undefined }}
        />
        <button
          type="submit"
          disabled={!ready}
          aria-disabled={state === "submitting" || undefined}
          className="c97-btn"
          style={{
            gap: "var(--c97-sp-1)",
            justifyContent: "center",
            cursor: state === "submitting" ? "wait" : undefined,
          }}
        >
          {state === "submitting" ? "Sending…" : "Join the list"}
          <ArrowRight size={16} className="c97-arrow" aria-hidden="true" />
        </button>
      </div>
      <noscript>
        <p className="c97-prose">This button needs JavaScript turned on to work.</p>
      </noscript>
      <p className="c97-prose" style={{ fontSize: "var(--c97-fs-small)", color: "var(--c97-ink-2)" }}>
        I will email you a link to confirm first. After that it is one note a month at most, and you
        can unsubscribe whenever you want.
      </p>
      {state === "error" ? (
        <p
          id={`newsletter-error-${source}`}
          role="alert"
          className="c97-prose"
          style={{ color: "var(--c97-negative)" }}
        >
          {message}
        </p>
      ) : null}
    </form>
  );
}
