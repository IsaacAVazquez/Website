/**
 * An easter egg for anyone who tries the address. It is a route handler, so
 * it never reaches the sitemap, which walks `page.tsx` files only.
 */
const BODY = `418 I'm a teapot

This address is a teapot, so it can't brew coffee. The status code comes from
RFC 2324, which was published as an April Fools' joke in 1998.
`;

// The body depends on the day, so the answer is never stored.
export const dynamic = "force-dynamic";

export function GET() {
  // RFC 2324 is dated 1 April 1998. The day is read off the server's clock,
  // which runs on UTC.
  const now = new Date();
  const birthday = now.getUTCMonth() === 3 && now.getUTCDate() === 1;
  const body = birthday
    ? `${BODY}\nToday is April 1, so the RFC turns ${now.getUTCFullYear() - 1998} today.\n`
    : BODY;
  return new Response(body, {
    status: 418,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
