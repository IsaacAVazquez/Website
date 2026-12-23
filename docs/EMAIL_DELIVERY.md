# Email delivery

The newsletter form asks for a confirmation before it adds anyone. `/api/newsletter/subscribe` sends an email through Resend and creates no contact, and `/api/newsletter/confirm` creates the contact once the person opens the link and presses the button on `/newsletter/confirm`. The email digest route, `/api/mba-jobs/email`, was deleted in PR #629, merged on 2026-10-21, because nothing called it, and it is in git history if a digest ever comes back.

## Production settings

Set these in Netlify's production environment. Netlify's Free plan requires the default All scopes; limiting variables to Builds and Functions requires a paid plan. Changes take effect on a new deployment, and running `publish-data.yml` from the Actions tab makes one, because `scripts/ci/netlify-ignore.sh` cancels Netlify's own builds of `main`. Keep credential values out of source files, public environment variables, and browser code.

| Setting | Purpose |
| --- | --- |
| `RESEND_CONTACTS_API_KEY` | Resend key with Full access. It sends the confirmation email and creates the contact. |
| `RESEND_FROM_EMAIL` | Bare sender address on a domain verified in the same Resend account. |
| `RESEND_NEWSLETTER_SEGMENT_ID` | Optional segment for newsletter contacts. |

The routes no longer read `RESEND_API_KEY`. The deleted digest used that name for a sending-only key, and a sending-only key would mail links that could never create a contact.

When this file last described the digest, in October 2026, the domain verified in the Resend account was `isaacavazquez.com`, with an extra `a` after `isaac`, and the site's own `isaacvazquez.com` was not. Check the Domains page in Resend before setting the sender, because Resend answers 403 for a domain it has not verified.

When the key or the sender is missing, or Resend refuses either one, the route logs an error and answers HTTP 503 with a message that signup is down, so a missing or rejected setting shows up in the function logs. Any other Resend error, or a request that never reaches Resend, answers HTTP 502 and asks the visitor to try again. No log line carries an address or a token.

Resend refuses a key or a sender with 401 or 403, with one exception. Its [error page](https://resend.com/docs/api-reference/errors), read on 2026-12-22, says every endpoint except sending answers 400 for a key that does not exist, and it gives that error the same name as any other bad request. `callResend` tells it apart by the message, `API key is invalid`, and treats it as a 401. If Resend rewords the message, the confirm route falls back to 502.

## The confirmation link

The link is `/newsletter/confirm#token=…`. The token holds the address, the form it came from, and an expiry a day out, encrypted and authenticated with AES-256-GCM under a key derived from `RESEND_CONTACTS_API_KEY`. Nothing is stored, so replacing that key voids any link already sent, and a link can be used again until it expires.

The token sits after the `#`, which browsers leave out of requests and referrers, and an inline script on the page takes it out of the address bar before Google Analytics loads. Mail scanners open links, so opening the page subscribes nobody. Click tracking is off by default in Resend and should stay off for this domain, because it would send the whole link through Resend's redirect.

The link always points at the site's canonical URL, so a signup made on a deploy preview is confirmed in production.

Resend's reference, read on 2026-12-22, says a contact can be updated by email with `PATCH /contacts/{email}` and added to a segment with `POST /contacts/{email}/segments/{segment_id}`. It does not say what creating a contact that already exists does. The confirm route therefore updates first and creates only when there is nothing to update, which is also what brings back somebody who had unsubscribed.

## Limits

The form allows five attempts per client IP an hour. In a day it allows five tries at an email per client IP, two emails per inbox, and 50 emails across the site, which is half of what Resend's free plan sends. `src/lib/sharedBudget.ts` counts them across function instances. Dots and `+tags` are ignored when counting an inbox, and `googlemail.com` counts as `gmail.com`.

A day is a UTC day, so an inbox can get two emails just before midnight UTC and two just after. A client is one IPv4 address or one IPv6 /48, so ten of them can still use up the site's day.

When Resend answers with an error, the inbox and the site get their units back, and the attempts and the client's share stay spent on purpose, so nobody can use the refund to keep calling Resend. When no answer comes back, nothing is returned, because the email may have gone out.

A spent IP or site limit answers HTTP 429. A spent inbox limit gets the same words as a sent email. The form never looks at the list, so it cannot say who is on it, but it can give away that an inbox was already emailed that day. A spent inbox answers faster, since nothing is sent, and while Resend is failing it still answers 200 where any other address gets an error.

[Resend's API key documentation](https://resend.com/docs/dashboard/api-keys/introduction) describes the permissions, and [Netlify's scope documentation](https://docs.netlify.com/build/environment-variables/overview/) explains the plan restriction.
