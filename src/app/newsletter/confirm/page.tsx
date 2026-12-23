import type { Metadata } from "next";
import { NewsletterConfirm } from "@/components/newsletter/NewsletterConfirm";
import { constructMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...constructMetadata({
    title: "Confirm Your Signup",
    description: "The last step in joining my email list, reached from the link in a confirmation email.",
    canonicalUrl: "/newsletter/confirm",
    // Only the link in an email leads here. noIndex also drops it from the
    // sitemap walk in src/lib/sitemap.js.
    noIndex: true,
  }),
  // Not "no-referrer", which can turn the confirm request's Origin into "null".
  referrer: "same-origin",
};

// Runs while the page is still parsing, so the token has left the address bar
// before Google Analytics or any other script loads and reads the URL.
const TAKE_TOKEN = `if(location.hash.startsWith("#token=")){window.__newsletterToken=location.hash.slice(7);history.replaceState(null,"",location.pathname)}`;

export default function NewsletterConfirmPage() {
  return (
    <section className="c97-band" data-c97-surface="paper" aria-label="Confirm your signup">
      <script dangerouslySetInnerHTML={{ __html: TAKE_TOKEN }} />
      <div className="c97-shell">
        <p className="c97-kicker">Newsletter</p>
        <h1 className="c97-display" style={{ marginTop: "var(--c97-sp-3)" }}>
          Confirm your signup.
        </h1>
        <p
          className="c97-lead"
          style={{ marginTop: "var(--c97-sp-3)", maxWidth: "var(--c97-measure-wide)" }}
        >
          Your address goes on my email list once you press the button here. I ask for this step so
          nobody can sign you up without you knowing about it.
        </p>
        <div style={{ marginTop: "var(--c97-sp-4)" }}>
          <NewsletterConfirm />
        </div>
      </div>
    </section>
  );
}
