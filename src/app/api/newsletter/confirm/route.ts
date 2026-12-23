import { NextRequest } from "next/server";
import {
  getClientIp,
  newsletterRateLimiter,
  rateLimitResponse,
} from "@/lib/rateLimit";
import { logger } from "@/lib/logger";
import { isRecord } from "@/lib/utils";
import {
  callResend,
  isOk,
  newsletterReply,
  newsletterSettings,
  readConfirmationToken,
  refuseForeignPost,
  resendFailed,
  signupIsDown,
} from "@/lib/newsletterSubscription";

/**
 * Opts the address in and returns the last Resend status.
 *
 * Resend's reference says nothing about creating a contact that already exists,
 * so this updates by email first, which is documented and also brings back
 * someone who had unsubscribed, and creates only when there is nothing to update.
 */
async function optIn(apiKey: string, email: string, source: string): Promise<number> {
  const segmentId = process.env.RESEND_NEWSLETTER_SEGMENT_ID?.trim();
  const contactPath = `/contacts/${encodeURIComponent(email)}`;

  const updated = await callResend(apiKey, "PATCH", contactPath, { unsubscribed: false });
  // The status for an unknown contact is not documented either. 404 is the
  // likely one, and the other two are the ones Resend uses for a bad request.
  if ([400, 404, 422].includes(updated)) {
    return callResend(apiKey, "POST", "/contacts", {
      email,
      unsubscribed: false,
      ...(segmentId ? { segments: [{ id: segmentId }] } : {}),
    });
  }
  if (!isOk(updated) || !segmentId) return updated;

  const added = await callResend(apiKey, "POST", `${contactPath}/segments/${segmentId}`);
  if ([400, 404, 409, 422].includes(added)) {
    // Possibly a contact already in the segment. They are opted in by now, and
    // a retry would get the same answer, so this is for the log only.
    logger.error("Resend did not add a confirmed contact to the newsletter segment", {
      source,
      statusCode: added,
    });
    return updated;
  }
  return added;
}

// POST only. Mail scanners open the links in an email, so opening one must not
// subscribe anybody, and the page behind it calls this from a button.
export async function POST(request: NextRequest) {
  const refused = refuseForeignPost(request);
  if (refused) return refused;

  const rateLimit = newsletterRateLimiter.check(`newsletter-confirm:${getClientIp(request)}`);
  if (!rateLimit.success) {
    return rateLimitResponse(rateLimit, "Too many attempts. Please try again later.");
  }

  const settings = newsletterSettings();
  if (!settings) {
    return signupIsDown("RESEND_CONTACTS_API_KEY or RESEND_FROM_EMAIL is missing or malformed");
  }

  const payload: unknown = await request.json().catch(() => null);
  const signup = isRecord(payload) ? readConfirmationToken(settings.apiKey, payload.token) : null;
  if (!signup) {
    return newsletterReply(400, "That link has expired or part of it is missing, so I could not confirm the signup.");
  }

  const status = await optIn(settings.apiKey, signup.email, signup.source);
  return isOk(status)
    ? newsletterReply(200, "You are on the list.", { source: signup.source })
    : resendFailed(status, signup.source, "I could not save that signup. Please try again.");
}
