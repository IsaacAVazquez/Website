---
version: 1
slug: "route-news-pulse"
primary_target: "route:/news-pulse"
related_targets: ["src/app/news-pulse/news-pulse-client.tsx","src/app/news-pulse/NewsFrontPage.tsx","src/app/news-pulse/news-pulse.css","src/app/news-pulse/news-pulse-state.ts"]
---

# News Pulse surface brief

Checked against the code on 2026-11-02.

Written on 2026-10-12 by the project sovereign stage 2 (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`, archetype Board, group G5).

## What the page is

A broadsheet front page over a media-monitoring desk, borrowing from a newspaper's front, Memeorandum, and Ground News's coverage counts, and none of their branding. The nameplate sits under a heavy rule in Newsreader with one sentence and a dateline row (the pull time, and the headline and outlet counts). The front page follows, the lead cross-outlet story as the banner headline with each outlet's own headline under it in two columns, the next five cross-outlet stories down a ruled right column with their outlet counts and their headlines one disclosure away, and the coverage matrix of outlet against topic. Then "Headlines" with the source filter, in columns by outlet, and "Tone and density", one ruled table of headlines, the tone split, words per headline, and readability by outlet.

## Decisions

The hero sheet, its three readouts, "Jump to the desk", "The desk" band, the Headlines, Coverage map, and Analysis tabs, the Coverage map view (its story clusters are the front page's right column and its topic list repeated the matrix), the Analysis view's three boxed panels, the cluster-by-outlet comparison table, and the bottom "Last fetched" line are cut. With the tabs gone, `view` is no longer a parameter and the state module keeps only `source`; an old `?view=coverage` link lands on the page with its source filter intact. Under 1024px the banner's outlet headlines and the topic coverage open in place, and print follows that narrow layout. The wide blocks are off by default and one `screen and (min-width: 64em)` query swaps them in, so paper takes the narrow page from every engine and no fractional width shows both. The story links are block links padded to 44px.

The source filter only narrows headlines the page already holds, so picking an outlet writes a plain history entry (`window.history.pushState`) and the client reads `source` from the address alone. The page still awaits `searchParams`, which is what keeps it rendered per request. The words-per-headline bar is set in rem by the client, 4rem for the outlet with the longest headlines and the others to scale. The tone note kept the sentence the page carried before the redesign, word for word, until #641 rewrote it on 2026-10-26 (the new sentence is pinned below).

The route has its own palette as `--np-*` on `.np-root`, a newsprint (#f6f3ec) with near-black ink in light and #141312 in dark, Newsreader for the nameplate, headlines, and section titles, the body face for kickers and tables, and hairline column rules. Outlet colours and the tone colours stay data on swatches and bars, with every figure in ink. On the dark paper a swatch carries a 1px ring inside its edge, since the NYT and Guardian fills are as dark as the paper. No typeface was added.

## Pinned, and kept

`data-testid="news-pulse-shell"` and `news-headlines-grid`; the `source` parameter and the "Source" combobox; the h1 "News Pulse"; article titles as h3; the "Refreshing live feeds" status; "Some feeds did not come through on this refresh." with the error list; the route error state and "Try again"; "No headlines match this filter."; "Show N headlines from N outlets" and the "Coverage by topic" list; "Show more"; "I read this as a rough lean in how each outlet frames its headlines, and it doesn't measure the sentiment of whole articles." (since 2026-10-26, when #641 replaced "I read this as directional framing pressure, not article-level sentiment."); the "NYT 1 · NPR 1" outlet counts under a right-column story.

The client test's tab cases became section cases (no tabs, an old view link keeps its filter, the tone table, the right column's stories), and the shell case reads the new standfirst and dateline. `e2e/product-surfaces.spec.ts` checks the front page, the Headlines heading, and the source filter instead of clicking the Coverage Map tab. `__tests__/news-pulse-css.test.ts` holds what a unit render cannot see, which is `screen` or `print` on every width query, the `.np-lg-only` and `.np-sm-only` blocks swapping at the one `screen and (min-width: 64em)` query, and the swatch's ring on the dark paper. The client test also holds the source filter's pushed history entry and the words-per-headline bars drawn to scale.

## Verified state on 2026-10-12

Against a production build, the contrast sweep found no failures in either theme and the layout sweep reported 0 fail (the reviews were last-row counts in the outlet columns, which depend on the pull). The banner headline sits at y392 at 1440x900 and y466 at 390x844, and the coverage matrix at y1365 at 1440 (before, the lead outlet list sat at y1016 and the matrix at y1364 at 1440, and the headlines grid at y1479 at 390). A keyboard walk reaches the lead story's links at the 12th stop and the source filter at the 28th, and Space opens a story's disclosure. Under reduced motion nothing animates. A Chromium print is in the G5 scratchpad.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 29/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Headline summaries cut mid-word and run list items together (6a-C-011)

Still open, with the options for each in the audit document:

- Coverage matrix columns are single headline words, not topics (6a-C-010, needs its own change)
- Outlet columns hold a recency slice, so two outlets show one headline each (6a-C-012, my call)
- Lead banner can be a video promo that does not name its subject (6a-C-013, my call)

## Site audit, 2026-12-24

The site audit fixes settled four things here. A topic is matched on its shortened form and printed in the spelling the headlines use most, so a column reads Christmas where it had read Christma. An accented name stays whole, and contractions and the "Continue reading" link at the end of a Guardian summary never become topics. In a contrast theme the outlet squares and the tone bars keep their own colours inside a ring in the theme's text colour, and the marks that are one colour take that text colour. The tone note holds to 62ch and its heading block is a column, because the wrapping row would set a note that narrow beside the title.
