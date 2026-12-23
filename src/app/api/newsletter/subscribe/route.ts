import { NextRequest } from "next/server";
import {
  getClientIp,
  newsletterRateLimiter,
  rateLimitResponse,
} from "@/lib/rateLimit";
import { spendSharedBudget } from "@/lib/sharedBudget";
import { absoluteUrl } from "@/lib/seo";
import { isRecord } from "@/lib/utils";
import {
  callResend,
  createConfirmationToken,
  inboxKey,
  isOk,
  newsletterReply,
  newsletterSettings,
  normalizeSubscriberEmail,
  refuseForeignPost,
  resendFailed,
  signupIsDown,
} from "@/lib/newsletterSubscription";

const ALLOWED_SOURCES = new Set(["writing", "agent_build_index"]);

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// Resend's free plan sends 100 emails a day, so a flood here leaves half of it.
const EMAILS_PER_DAY = 50;

const ATTEMPTS = { name: "newsletter-attempts", limit: 200, windowMs: HOUR_MS, perClient: 5 };
// A client's share counts tries that got this far, and is never given back.
// ponytail: a client is an IPv4 address or an IPv6 /48, so ten of them can still
// spend the site's day. A day is a UTC day, so an inbox can get four emails
// around midnight.
const EMAILS = { name: "newsletter-emails", limit: EMAILS_PER_DAY, windowMs: DAY_MS, perClient: 5 };
const INBOXES = { name: "newsletter-inboxes", limit: EMAILS_PER_DAY, windowMs: DAY_MS, perClient: 2 };

const TOO_MANY_ATTEMPTS = "Too many attempts. Please try again later.";

// The same words for a sent email and for an inbox that has had its two. The
// form knows nothing about who is on the list. It can still give away that an
// inbox was emailed today, because a refused inbox answers faster, and answers
// 200 while Resend is failing for everybody else.
function checkInboxResponse() {
  return newsletterReply(
    200,
    "Check your inbox for an email from me. You are on the list once you open its link and press the button. The link works for a day, and if nothing arrives, look in spam or try again tomorrow."
  );
}

function confirmationEmail(link: string) {
  return `<p>Hi there,</p>
<p>Someone, hopefully you, typed this address into the newsletter form on my site. If that was you, open the link below and press the button to join the list.</p>
<p><a href="${link}">Confirm my signup</a></p>
<p>The link works for a day. If it wasn't you, you can ignore this email and I won't add you to anything.</p>
<p>Isaac</p>`;
}

export async function POST(request: NextRequest) {
  const refused = refuseForeignPost(request);
  if (refused) return refused;

  const ip = getClientIp(request);
  const rateLimit = newsletterRateLimiter.check(`newsletter:${ip}`);
  if (!rateLimit.success) return rateLimitResponse(rateLimit, TOO_MANY_ATTEMPTS);

  const payload: unknown = await request.json().catch(() => null);
  if (!isRecord(payload)) return newsletterReply(400, "Enter a valid email address.");

  // A filled honeypot is treated as a successful no-op so automated form
  // submitters get no useful signal about the filter.
  if (typeof payload.company === "string" && payload.company.trim()) {
    return checkInboxResponse();
  }

  const email = normalizeSubscriberEmail(payload.email);
  if (!email) return newsletterReply(400, "Enter a valid email address.");

  const source =
    typeof payload.source === "string" && ALLOWED_SOURCES.has(payload.source)
      ? payload.source
      : "writing";
  const settings = newsletterSettings();
  if (!settings) {
    return signupIsDown("RESEND_CONTACTS_API_KEY or RESEND_FROM_EMAIL is missing or malformed", { source });
  }

  if (!(await spendSharedBudget(ATTEMPTS, { client: ip }))) {
    return rateLimitResponse({ ...rateLimit, remaining: 0 }, TOO_MANY_ATTEMPTS);
  }
  // This comes before the inbox's cap. The other way round, a spent day would
  // answer differently for an address that already got its emails.
  if (!(await spendSharedBudget(EMAILS, { client: ip }))) {
    return newsletterReply(
      429,
      "That is as many confirmation emails as I can send right now. Please try again tomorrow."
    );
  }
  const inbox = inboxKey(email);
  if (!(await spendSharedBudget(INBOXES, { client: inbox }))) {
    // Only the site's unit goes back. Giving back the client's too would let
    // them tell a refused inbox by how many tries they have left.
    await spendSharedBudget(EMAILS, { cost: -1 });
    return checkInboxResponse();
  }

  // The token sits after the #, which browsers keep out of requests and
  // referrers, so it reaches no server log.
  const token = createConfirmationToken(settings.apiKey, email, source);
  const status = await callResend(settings.apiKey, "POST", "/emails", {
    from: `Isaac Vazquez <${settings.from}>`,
    to: [email],
    subject: "Confirm your signup to my email list",
    html: confirmationEmail(absoluteUrl(`/newsletter/confirm#token=${token}`)),
  });
  if (isOk(status)) return checkInboxResponse();

  // Resend answered with an error, so nothing was sent and the inbox and the
  // site get their units back. No answer (0) may still have sent the email. The
  // site's refund leaves out the client on purpose. Their share stays spent, and
  // so do the attempts, so nobody can use refunds to keep calling Resend.
  if (status !== 0) {
    await Promise.all([
      spendSharedBudget(INBOXES, { cost: -1, client: inbox }),
      spendSharedBudget(EMAILS, { cost: -1 }),
    ]);
  }
  return resendFailed(status, source, "I could not send that confirmation email. Please try again.");
}
