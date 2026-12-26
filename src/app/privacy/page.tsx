import { Metadata } from "next";
import Link from "next/link";
import { constructMetadata, generateBreadcrumbStructuredData } from "@/lib/seo";
import { StructuredData } from "@/components/StructuredData";

/*
 * Every claim here points at code. Analytics is `src/components/analytics/*`
 * and `src/lib/analytics.ts` (GA4 loads only when NEXT_PUBLIC_GA_MEASUREMENT_ID
 * is set, which it is in production), the tools' storage is
 * `src/lib/browserStorage.ts` and the hooks that call it, a flight look up is
 * `src/app/api/flights/*`, stock prices are `src/lib/investmentsQuoteBatch.ts`,
 * the IP address counts are `src/lib/rateLimit.ts` and `src/lib/sharedBudget.ts`,
 * the maps are `src/lib/leaflet.ts`, and the signup is
 * `src/app/api/newsletter/*` with `src/lib/newsletterSubscription.ts`. `src/proxy.ts`
 * names the hosts a browser may reach, though it lets a picture come from any https host.
 * Change this page when any of those change what they collect or where they send it.
 */

const UPDATED = "2026-12-25";

// The kicker prints the same date the metadata carries, so the two cannot drift.
const UPDATED_LABEL = new Date(`${UPDATED}T00:00:00Z`).toLocaleDateString("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const privacyDescription =
  "What this site collects and where it goes, from Google Analytics, to tools that save entries in your own browser, to the one form that sends an email address.";

export const metadata: Metadata = constructMetadata({
  title: "Privacy | Isaac Vazquez",
  description: privacyDescription,
  canonicalUrl: "/privacy",
  dateModified: UPDATED,
});

const storedTools = [
  "the investments dashboard, its retirement planner, and Before You Buy",
  "the budget planner, the rent versus buy calculator, and the offer comparison",
  "the fantasy football rankings, draft trackers, mock draft, and trade calculator, and the team you save on the weekly and waiver boards",
  "the fantasy Formula 1 lineup, prices, and race notebook",
  "Score Pools",
  "the job search tracker",
  "the travel planner and the travel deal lab",
  "the flights you log on the flight tracker",
  "the wine cellar, the museum log, the recipe finder, and the food map",
  "the teams, players, races, launches, and companies you follow on the league pages, golf, Formula 1, the polling aggregator, SpaceX Mission Control, and the startup tracker",
  "the standings, polling averages, and launch details you saw last time, so those pages can show what changed",
  "your research notes on the startup tracker",
  "the comparisons, shortlists, and places you save on the AI dev tools, Frontier Models, GitHub Trending, and Earthquake Pulse pages",
  "Decision Lab's saved bets and the enablement assistant's team records",
  "your Bay Area Transit commute",
  "the time of your last visit to News Pulse",
  "the blackjack trainer's progress and the arcade's high score",
  "your entries in the hidden 1997 guestbook and the count of hidden stamps you have left",
];

const secondaryProseStyle = {
  marginTop: "var(--c97-sp-2)",
  color: "var(--c97-ink-2)",
} as const;

const proseStyle = { marginTop: "var(--c97-sp-2)" } as const;

export default function PrivacyPage() {
  return (
    <>
      <StructuredData
        type="WebPage"
        data={{
          title: "Privacy",
          description: privacyDescription,
          url: "https://isaacvazquez.com/privacy",
          dateModified: UPDATED,
        }}
      />
      <StructuredData
        type="BreadcrumbList"
        data={{
          items: generateBreadcrumbStructuredData([
            { name: "Home", url: "/" },
            { name: "Privacy", url: "/privacy" },
          ]).itemListElement,
        }}
      />

      <section className="c97-band" data-c97-surface="paper" aria-label="Privacy">
        <div className="c97-shell">
          <p className="c97-kicker">Privacy · Updated {UPDATED_LABEL}</p>
          <h1 className="c97-display" style={{ marginTop: "var(--c97-sp-3)" }}>
            What this site keeps track of, and where it goes.
          </h1>
          <p
            className="c97-lead"
            style={{
              marginTop: "var(--c97-sp-3)",
              maxWidth: "var(--c97-measure-wide)",
            }}
          >
            This is a personal site, so I try to keep what it collects small. Everything on this
            page is what the code behind the site actually does, and when that changes I update it
            here.
          </p>
        </div>
      </section>

      <section className="c97-band c97-band-continues" data-c97-surface="paper">
        <div className="c97-shell">
          <h2 className="c97-serif c97-h2">Analytics</h2>
          <p className="c97-prose" style={proseStyle}>
            I use Google Analytics 4 to see which pages people read. Its script loads from
            googletagmanager.com, and the site sends Google a page view each time a page opens. A
            page view includes the page&apos;s address. The search, writing, and dashboards pages
            and many of the tools keep your search words, filters, and picks in the address, so you
            can link to what you see and come back to it, which means a page view can carry them to
            Google.
          </p>
          <p className="c97-prose" style={proseStyle}>
            On top of page views, the site sends a few events of its own, which are clicks on the
            header and search result links, filter changes on the search page, how many results a
            search returned, copying a code
            sample out of an article, how far down a long page you scroll (at 25, 50, 75, and 100
            percent), a confirmed newsletter signup, a click on the résumé download, and a click on my email
            address or my LinkedIn or GitHub profile. A few of the tools also send one event the
            first time you use a feature after a page loads, like making a pick in a draft tracker,
            adding a player to the trade calculator, or changing an input on the retirement or rent
            versus buy calculators. None of these events add what you typed or which filter you
            picked. They carry the page&apos;s address, which can hold those the same way it does in
            a page view, the name of the feature or the link you clicked, and a
            number where one applies, like the result count or the scroll percentage, and the
            signup event carries which form you used and not your email address.
          </p>
          <p className="c97-prose" style={secondaryProseStyle}>
            I don&apos;t run session recordings or heatmaps on this site.
          </p>
        </div>
      </section>

      <section className="c97-band c97-sheet" data-c97-surface="bone" data-seam="deckle">
        <div className="c97-shell">
          <h2 className="c97-serif c97-h2">Cookies and browser storage</h2>
          <p className="c97-prose" style={proseStyle}>
            The site&apos;s own code doesn&apos;t set any cookies. Google Analytics sets its own
            cookies so it can tell a first visit from a return visit, and if you block them every
            page here still works.
          </p>
          <p className="c97-prose" style={proseStyle}>
            A number of the tools save what you enter in your browser&apos;s local storage, so it is
            still there when you come back. That covers
          </p>
          <ul className="c97-list" style={proseStyle}>
            {storedTools.map((tool) => (
              <li key={tool}>{tool}</li>
            ))}
          </ul>
          <p className="c97-prose" style={proseStyle}>
            The light or dark theme you pick is saved the same way. What you save stays in your
            browser and is not stored on a server I run. A few tools do ask this site&apos;s
            server to look something up, so the investments dashboard sends the ticker symbols you
            hold or look up, which the server passes to Finnhub to get their prices, the job search
            tracker sends the companies you watch to get
            their openings, the league pages ask for the schedule of each team you
            follow, Bay Area Transit asks for the trains at the station you pick, and search sends
            the words you type to find matches. Clearing your
            browser&apos;s data for isaacvazquez.com removes everything the tools saved.
          </p>
          <p className="c97-prose" style={proseStyle}>
            The nearest station button on Bay Area Transit asks your browser for your location. The
            page finds the closest station in your browser, so this site never sends or saves your
            location, and it looks up only that station, the way it does one you pick.
          </p>
          <p className="c97-prose" style={proseStyle}>
            Looking up a flight on the{" "}
            <Link href="/flight-tracker" className="c97-link">
              flight tracker
            </Link>{" "}
            goes further, because this site&apos;s server passes part of it on. It asks adsb.lol
            where the plane is by its callsign, which is the airline and the flight number, and it
            asks the National Weather Service&apos;s aviationweather.gov for the weather at the two
            airports. It also reads the FAA&apos;s list of delays, which covers every airport, so
            nothing about your flight goes with that one. All three requests come from the
            site&apos;s server. The server reuses each position for about two minutes, and the last
            ones stay in Netlify&apos;s storage until the next look up replaces them. It also counts
            look ups there by IP address over a day, with each address turned into a scrambled code,
            and the first look up after that day replaces the counts. Your saved log isn&apos;t part
            of any of this.
          </p>
          <p className="c97-prose" style={proseStyle}>
            The hidden visit receipt keeps up to 40 public tools and main pages opened in the
            tab&apos;s session storage, which normally clears when you close the tab. It leaves
            out search queries, article addresses, and private tools. You can clear it on the
            receipt page. The receipt and guestbook stay in your browser and are never sent
            to a server.
          </p>
        </div>
      </section>

      <section className="c97-band c97-sheet" data-c97-surface="paper" data-seam="deckle">
        <div className="c97-shell">
          <h2 className="c97-serif c97-h2">Email addresses you send</h2>
          <p className="c97-prose" style={proseStyle}>
            One form sends an email address off the page. The newsletter signup on the{" "}
            <Link href="/agent-build-index" className="c97-link">
              agent build index
            </Link>{" "}
            sends the address you type to Resend, the service I use for email, which sends you one
            message with a link to confirm. Your address goes on my list only after you open that
            link and press the button. The link carries your address in encrypted form, and the page
            takes that part out of its address before Google Analytics loads. Resend also keeps its
            own record of the emails it sends.
          </p>
          <p className="c97-prose" style={proseStyle}>
            To keep the form from being used to fill up someone else&apos;s inbox, the server counts
            signup attempts by IP address over an hour, and confirmation emails by IP address and by
            email address over a day. Those counts are kept in Netlify&apos;s storage with each
            address turned into a scrambled code, and the first signup after that time replaces
            them. The server also keeps your IP address as it is, without the scrambling, in its own
            memory for about an hour after you use the form or the confirm button.
          </p>
        </div>
      </section>

      <section className="c97-band c97-sheet" data-c97-surface="bone" data-seam="deckle">
        <div className="c97-shell">
          <h2 className="c97-serif c97-h2">Hosting</h2>
          <p className="c97-prose" style={proseStyle}>
            Netlify hosts the site, and requests reach it through Cloudflare. Both of them handle
            every request the way any web host does, which includes seeing your IP address.
          </p>
          <p className="c97-prose" style={proseStyle}>
            Some pages also load files from another company straight into your browser, so that
            company sees your IP address when you open the page. The team logos and driver photos on
            the sports pages come from ESPN, football-data.org, MLB, and Formula 1. The food map and
            Bay Area Transit load their map code from unpkg.com and their map pictures from
            OpenStreetMap, which can also tell which area you are looking at.
          </p>
          <p className="c97-prose" style={proseStyle}>
            To keep one visitor from using up the look ups, the server keeps your IP address in its
            own memory for about a minute after requests like a search, a stock price, a list of job
            openings, or a flight. It also counts stock price look ups by IP address in
            Netlify&apos;s storage, with each address turned into a scrambled code, and the first one
            after a minute replaces the counts.
          </p>
          <h2 className="c97-serif c97-h2" style={{ marginTop: "var(--c97-sp-5)" }}>
            Questions
          </h2>
          <p className="c97-prose" style={proseStyle}>
            If you have a question about any of this, you can reach me through the{" "}
            <Link href="/contact" className="c97-link">
              contact page
            </Link>
            .
          </p>
        </div>
      </section>
    </>
  );
}
