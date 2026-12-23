import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "./logger";
import { siteConfig } from "./seo";

// The pattern browsers use for <input type="email">, plus a required dot. The
// narrow character set matters, because `a<victim@example.com>` is a display
// name to Resend and would count as a new address against the daily cap.
const EMAIL_PATTERN = /^[\w.!#$%&'*+/=?^`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function normalizeSubscriberEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  return EMAIL_PATTERN.test(email) ? email : null;
}

/**
 * One id per inbox for the daily cap. Dots and +tags are dropped because many
 * providers deliver every spelling to the same person, and googlemail.com is
 * another name for gmail.com. Never send to this.
 */
export function inboxKey(email: string): string {
  const at = email.lastIndexOf("@");
  const domain = email.slice(at).replace(/^@googlemail\.com$/, "@gmail.com");
  return email.slice(0, at).replace(/\+.*|\./g, "") + domain;
}

/**
 * The settings the signup needs, or null while it is off. RESEND_API_KEY is not
 * a fallback, because a sending-only key would mail confirmation links that
 * could never create a contact.
 */
export function newsletterSettings(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_CONTACTS_API_KEY?.trim();
  const from = normalizeSubscriberEmail(process.env.RESEND_FROM_EMAIL);
  return apiKey && from ? { apiKey, from } : null;
}

const TOKEN_LIFETIME_MS = 24 * 60 * 60 * 1000;
const IV_BYTES = 12;
const TAG_BYTES = 16;

function tokenKey(apiKey: string): Buffer {
  return Buffer.from(hkdfSync("sha256", apiKey, "", "newsletter-confirmation-v1", 32));
}

/** AES-256-GCM over the address, so the link neither shows it nor can be forged. */
export function createConfirmationToken(apiKey: string, email: string, source: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", tokenKey(apiKey), iv);
  const payload = JSON.stringify({ email, source, expires: Date.now() + TOKEN_LIFETIME_MS });
  return Buffer.concat([iv, cipher.update(payload, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

/** What the token holds, or null if it is malformed, altered, expired, or from another key. */
export function readConfirmationToken(
  apiKey: string,
  token: unknown
): { email: string; source: string } | null {
  if (typeof token !== "string") return null;
  try {
    const bytes = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", tokenKey(apiKey), bytes.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(bytes.subarray(-TAG_BYTES));
    const payload = JSON.parse(
      Buffer.concat([decipher.update(bytes.subarray(IV_BYTES, -TAG_BYTES)), decipher.final()]).toString("utf8")
    );
    return payload.expires > Date.now() ? { email: payload.email, source: payload.source } : null;
  } catch {
    return null;
  }
}

/**
 * Call Resend and return the HTTP status, or 0 when no answer came back.
 *
 * Resend answers 400 for a key that does not exist everywhere but on sending,
 * where it is 401. This returns 401 for both. Resend names the error
 * `validation_error`, the same as any bad request, so only the message tells
 * them apart (resend.com/docs/api-reference/errors, read 2026-12-22).
 */
export async function callResend(
  apiKey: string,
  method: "POST" | "PATCH",
  path: string,
  body?: unknown
): Promise<number> {
  try {
    const response = await fetch(`https://api.resend.com${path}`, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 400) {
      const error = await response.json().catch(() => null);
      if (error?.message === "API key is invalid") return 401;
    }
    return response.status;
  } catch {
    return 0;
  }
}

export const isOk = (status: number) => status >= 200 && status < 300;

export function newsletterReply(status: number, message: string, extra: object = {}) {
  return NextResponse.json(
    { success: status === 200, message, ...extra },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

// Missing settings and a key Resend rejects both mean the form cannot save
// anyone until the configuration changes, so the visitor is told the form is
// off and is not asked to retry.
export function signupIsDown(reason: string, details: Record<string, unknown> = {}) {
  logger.error(`Newsletter signup is off because ${reason}`, details);
  return newsletterReply(
    503,
    "Email signup is down on my side, so nothing was saved. The contact page works in the meantime."
  );
}

/** The answer for a failed Resend call. A 401 or 403 does not clear on a retry. */
export function resendFailed(statusCode: number, source: string, message: string) {
  if (statusCode === 401 || statusCode === 403) {
    return signupIsDown("Resend rejected the key or the sender", { source, statusCode });
  }
  logger.error("Newsletter request to Resend failed", { source, statusCode });
  return newsletterReply(502, message);
}

/**
 * Refuses a POST another site's page could make a visitor's browser send, or
 * null when the request is fine. A cross-site form can only send the simple
 * content types, and a cross-site script carries its own Origin.
 */
export function refuseForeignPost(request: NextRequest): NextResponse | null {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return newsletterReply(415, "This address only takes JSON from the form on my site.");
  }

  const origin = request.headers.get("origin");
  // The request's own host covers localhost and deploy previews. The canonical
  // host is there in case a proxy in front of the function rewrites Host.
  const hosts = [request.headers.get("host"), request.nextUrl.host, new URL(siteConfig.url).host];
  if (origin && !hosts.some((host) => origin === `https://${host}` || origin === `http://${host}`)) {
    return newsletterReply(403, "This address only takes signups from the form on my site.");
  }
  return null;
}
