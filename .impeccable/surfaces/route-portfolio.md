---
version: 1
slug: "route-portfolio"
primary_target: "route:/portfolio"
related_targets: ["src/components/catalog97/Catalog97Portfolio.tsx","src/constants/caseStudies.ts"]
---

**Superseded in part on 2026-09-23.** The seven designed routes now use the print shop layout in `STYLING.md`, and it overrides anything below that disagrees. The pine, camel, and tobacco surfaces were renamed and repainted as `ink-blue`, `ink-saffron`, and `ink-vermilion`, and `ink-peach` was added, so read any mention of pine, camel, or tobacco below as the ink that replaced it. Anton now also sets the h1 and section h2s through `.c97-poster`, so the numerals-only Anton rule is retired. Vermilion carries body text with the darkest ink (4.62:1), so the tobacco large-text-only rule is retired too. Bands that change surface tear over each other, and the one allowed shadow is the hard `.c97-offset` in the second ink.

# Work index surface brief
Checked against the code on 2026-11-02.

**Scope.** The `/portfolio` route, rendered by `src/components/catalog97/Catalog97Portfolio.tsx`. One of the seven Catalog 97 surfaces.

**Visitor mode.** Experience. The artifact leads; the interface recedes.

**Job / action.** Scan the body of shipped work, find one project worth opening, and read the decision behind it.

**Route constraints.** The h1 "The work I’d show first, and the decisions behind it." is a test anchor, which `src/app/__tests__/portfolio-shell.test.tsx` matches as `/the work i.{0,3}d show first, and the decisions behind it/i`. It replaced "Everything I've shipped, and the decisions behind it." on 2026-10-19 (15921ccde, PR #617), when the route became the curated story and `/dashboards` became the inventory. It is a server component. It renders the first `WORK_LEAD_COUNT` (4) projects of `PORTFOLIO_PROJECT_ORDER` as lead entries on saffron, the Juno and Civitech write-ups on blue under "Where the product work came from", and the chocolate CTA, and the hero line points at `/dashboards`, which holds the name search, the `classifyToolSlug` filter and every tool. The unit test pins five h2s (the four leads plus the write-ups heading), both write-up links, and the live count ("all 34 tools" on 2026-11-02) beside the `/dashboards` link. `e2e/portfolio-shell.spec.ts` pins the Before You Buy, Juno and Civitech headings, one `/dashboards` link in `main`, no searchbox or combobox, and entries that link straight to their tools, and `e2e/footer-cta.spec.ts` pins the "Ask about one" CTA. The two-tier camel and pine split of 2026-08-03 is history (see the 2026-10-19 loop below). The CTA's line, under a "Write-ups" kicker, has read "Each of these has a build note in the writing archive, and I am happy to walk through any of them." since 2026-10-19 (15921ccde).

**Visual world: Catalog 97.** `DESIGN.md` describes Catalog 97 as shipped, and `context.mjs` auto-loading it now points a pass at the right spec for this surface. Tokens live in `src/app/catalog97.css`.

**Do not re-litigate (settled 2026-08-02).**
- Tobacco is a large-text-only field. Paper ink on it is 4.36:1, which clears 3:1 for large text and never clears 4.5:1 for body. A tobacco band carries `--c97-fs-h2` (24px floor) and up, or no text at all. Not a defect; solved by size rather than by darkening the colour.
- Anton draws numerals at `--c97-fs-plate` only. Never running text, never headings, and there is no smaller numeral step. This replaced the earlier one-Anton-per-view rule.
- The scales are frozen: 9 type steps, 8 spacing values (`--c97-gutter` plus `--c97-sp-1..7`), 4 line heights, 3 measures plus `--c97-container`. `--c97-touch-y/x` sit outside the spacing ladder on purpose, solved backwards from the 44px floor.
- Every `--c97-*` value is declared under `[data-c97]` or `[data-c97-surface]`, never under a class, so a token consumer can skip class rules wholesale.
- Image slots without a photograph render as flat Stone or Tobacco fields, which is the design’s own layout rule for a missing photograph. Corrected 2026-09-14, the headshot at `/images/headshot-home.webp` fills the portrait slot on / and /about, so those two slots show a photograph.

As of 2026-11-02 the scale and declaration bullets are out of date. The type scale has 11 steps, since `--c97-fs-poster` and `--c97-fs-poster-sm` arrived on 2026-09-24, the spacing ladder has 9 values, since `--c97-sp-0` arrived on 2026-10-02, and `--c97-container-wide` (1376px) and the 720px prose column `--c97-column` sit beside `--c97-container`. Some `--c97-*` values are also declared outside `[data-c97]` and `[data-c97-surface]`, from the `--c97-z-*` stacking tokens and the motion curves on `:root`, to the `--c97-monet-*` canvas on `.c97-header-brand`, to per-component overrides such as `--c97-overprint` on the About plate.

**Verified state.** 0 contrast failures across 2774 text nodes in both themes, each resolved against its own enclosing surface and backdrop. Zero shadows, zero radii above 2px, zero off-palette hex in components. `focus-visible` covers anchors, buttons, inputs, textareas, selects and summaries. Until 2026-09-14 each of those rings also carried a 4px radius and a signal-orange halo inherited from `globals.css`, and the `.c97-page` focus rule now sets `border-radius: 0` and `box-shadow: none`. Exactly one `aria-current` per route. Espresso footer present. No two Pine bands adjacent, and at least two brown bands per route. As of 2026-11-02 the brown-band count describes the 2026-08-02 palette, since under the print shop layout the espresso footer is the only brown sheet on every designed route except `/portfolio`, whose CTA band is chocolate.

**Commands worth running.** `critique` and `audit` to find. Then only what the findings name. `polish` last. Never `document` here (it would regenerate DESIGN.md against the wrong world), and never both halves of `bolder`/`quieter` or `overdrive`/`distill`.

**Settled 2026-08-02 (critique, degraded single-context).** The anchor reset is `:where(.c97-page) a`, not `.c97-page a`. At `.c97-page a` it scored (0,1,1) and outranked every single-class component rule, so each `.c97-btn` rendered as a `<Link>` discarded its own `color: var(--c97-surface)` and inherited the band ink instead. Measured live: "See the work" was espresso on chocolate at 1.4:1, and `.c97-btn-invert`, whose background is `--c97-ink`, was heading for 1:1 invisible text on six routes. All 13 buttons on the site are anchors, so all 13 were affected. Static token-math audits miss this because they read the declared rule rather than the winning cascade. Do not raise the `:where()` back to a plain class, and re-measure buttons in a browser after any change to the anchor reset.

**Settled 2026-08-02 (mobile pass).** The header wordmark carries `.c97-brand`, which applies the same padding-plus-negative-margin hit target as `.c97-microlink`. At 390px it measured a 23px tap target before this, under the 44px floor the rest of the site holds; it is 55px now. Dark mode is verified live rather than by token math: all eight surfaces render their derived dark values and both themes measure zero contrast failures. When re-measuring after a theme toggle, wait a tick before reading computed styles, because reading in the same synchronous block returns the pre-toggle paint and looks like dark mode is broken when it is not.

**Corrected 2026-08-03 (layout sweep). The filter row's row gap is `--c97-sp-5`, not `--c97-sp-3`.** The entry below treats the tablist wrap as a settled matter, and that conclusion came from measuring at 1440 only. `--c97-sp-3` clamps to 22px on a phone against 50px `.c97-microlink` hit boxes, which put wrapped rows 39px apart. The identical control on `/dashboards` measured eight overlapping tap-target pairs at 320 because of it, and this one had the same geometry. The two axes are separate now, and this route measures zero overlapping pairs at 320 with the rows 57px apart. Everything the entry below says about not tightening the gap still stands. The ledger deliberately does not take `c97-row-stack-sm`, the mobile row-stacking class added for the writing archive, because its second cell is a bare year that already fits beside the title.

**Settled 2026-08-03 (layout, degraded single-context). The pine ledger is two columns above roughly 780px and one below.** The two-tier split itself did not change and is still four full-weight entries on camel with the remainder below. What changed is the ledger's internal layout. `.c97-row` is `1fr auto`, so as one full-width column inside the 1080px shell the title track measured 1020px while a title's text runs about 140px to 250px, which left a void of roughly 910px at the median between a title and its own date, with nothing bridging it, repeated 29 times. That is the scanning failure a ledger exists to prevent. The title track is 446px now and the measured void runs 131px at the minimum, 336px at the median and 386px at the maximum, so it is down by about 574px per row, which is exactly the track reduction. The pine band went from 1940px to 1142px and the page from 4496px to 3698px at 1440. A hairline per row would also close the gap and the design owns that device, but proximity gets there without adding 29 rules, which is the order the layout playbook asks for. Reading order is row-major, so the grid fills left to right and then down, and DOM order matches visual order with zero inversions at both widths.

**The heading sizes on this route now map one to one with the heading levels, and the first attempt at that was wrong.** "The rest of the index" was an `h2` carrying `c97-kicker`, so it rendered at 11px directly above 22px children while its four sibling `h2`s in the camel band ran at 32px. `c97-h3` was tried first, on the reasoning that the ledger is the quiet tier and its header should stay quiet, and it does not survive mobile. Both steps clamp down at 390px, `--c97-fs-h3` to 20px and `--c97-fs-lead` to 19px, so the header sat one pixel above its own children and the nesting went invisible, which is the same defect one step over. `c97-h2` clamps to 24px against 19px at 390 and is 32px against 22px at 1440. Every `h2` on the route draws at one size now, which is the thing to preserve if this is ever revisited.

**The 29 ledger titles are `h3` rather than `div`.** They are the same kind of thing as the four `h2` entries in the camel band, so as plain divs they left 29 of the 33 projects unreachable by heading navigation while 4 were reachable. The level mirrors the two-tier split the design already makes visually, and `c97-lead` carries the size, so nothing moved on screen. The outline reads one `h1`, five `h2` and 29 `h3`.

**Checked and deliberately left alone.** `.c97-row` sizes its date track to content and sits it flush right, so dates align to the same right edge across every row while their left edges vary. That is correct for a ledger and is not a defect. The tablist wraps to two rows at 1440 with 50px targets, which is the same measured and settled situation recorded at length in `route-dashboards.md`, so do not try to even up the wrap here either.

**Verified live after the change.** One `h1`, five `h2` all at 32px, 29 `h3` all at 22px at 1440, and 24px against 19px at 390. Two ledger columns at 1440 and one at 390, 29 rows either way. Zero overlapping link pairs at both widths, zero horizontal overflow, zero DOM to visual order inversions. Typecheck clean, and 42 tests passing across the seven suites in `src/app/__tests__` and `src/components/__tests__` plus `src/constants/__tests__/caseStudies.test.ts`.

## Loop, 2026-09-14

Mode stays Experience. This loop critiqued, fixed and re-scored the route alongside the other Catalog 97 surfaces, and it also scored the click-through a visitor gets from a card, which is recorded here and has no brief of its own. The pre-fix snapshot is `2026-09-14T18-34-43Z__route-portfolio.md` at 20/36 (56%, Acceptable) with 1 P1, and the post-fix snapshot from the same day scores 21/36 (58%, Acceptable) with 0 P0 and 0 P1.

### What landed, with measured evidence

The CTA reads "Most of these have a build note in the writing archive, and I am happy to walk through any of them." The four camel lead cards carry a "How I built it" link to their build note, and the sweep got HTTP 200 from all four (building-an-investment-research-platform, interchange-iq-payment-fee-analyzer, building-news-pulse-dashboard, mapping-the-ai-dev-tool-ecosystem). The map lives in `PROJECT_BUILD_NOTES` in `src/constants/caseStudies.ts`, and 31 of the 33 projects have an entry. The Investment Analytics Platform record now says "reading committed snapshots of a Yahoo Finance dataset, with Finnhub quotes", lists "Finnhub API" in tools and "Committed snapshots" in metrics, which matches the landing's "Market quotes via Finnhub". The search placeholder measures 5.4:1 in light and 7.26:1 in dark, up from 3.02:1 in light. After the re-score and sweep, the ledger header was changed to print `ledger.length`, so it counts the 29 rows under it where it used to print 33, and that was checked only by a targeted text check. Focus rings measured radius 0 and no shadow on all 67 focusables in both themes, and the header held 188.4px at 390, 122.8px at 768 and 114px at 1440 with CLS 0.

### The click-through to /portfolio/[slug]

Every record has a `link`, and `src/app/portfolio/[slug]/page.tsx` redirects to it, so a card click leaves Catalog 97. Sampled from the Investment Analytics Platform lead card at 1440, it lands on `/investments`, h1 "Investments", with the Working Instrument header ("Home, About, Projects, Writing, Investments, Fantasy, Resume, Contact"), no link back to Work, and the build note at 3,746px of a 4,380px page. It scored 19/40 (48%, Poor) before and after, with two P1s kept on purpose (the redirect in place of a case study, and no bridge or return path across the world change). The post-fix snapshot for `route:/portfolio/[slug]` carries both as its live backlog. Also still open there are [P2] link name versus landing h1, [P2] the unrendered template's empty sections, and [P2] the voice compressions in `src/components/projectBuildNoteContent.ts`, none of which was re-checked.

As of 2026-10-02 the template is gone. `src/app/portfolio/[slug]/page.tsx` is a redirect stub that generates a static param per case study, permanent-redirects each to its live tool, and returns a 404 for any other slug, so the empty-sections P2 has nothing left to point at. The Working Instrument header was deleted on 2026-09-16, so every landing now prints inside the Catalog 97 shell, and the world-change P1 above describes the state on 2026-09-14.

### Decisions that apply to this surface

Work cards keep opening the live tool, and only the four lead cards carry build-note links. /portfolio/[slug] only redirects, now to tools that all print in Catalog 97. "Featured first" and "Live first" stay in the sort select. As of 2026-11-02 that sort select is gone, since the curation of 2026-10-19 (15921ccde), so the last decision has nothing left to apply to.

### False positives worth not re-deriving

The in-page detector overlay is blocked by the enforcing CSP in `src/proxy.ts`, and `impeccable detect` returns `[]` on the Catalog 97 components. Its only findings on 2026-09-14 were in the old case study template in `src/app/portfolio/[slug]/page.tsx` (a side-tab border and a font-size advisory), which never rendered and was deleted on 2026-10-02. `critique-storage latest` on a `route:` target closes the snapshot it finds, because the helper fingerprints the route as a missing local file. That is how the pre-fix `route-portfolio-slug` snapshot was marked closed on 2026-09-14 with its P1s still open, so read snapshots with `trend` or by filename. As of 2026-11-02, outside production the CSP in `src/proxy.ts` has allowed `http://localhost:8400` since 2026-09-24 so Impeccable live mode can load its picker, which means a dev server may now load the overlay. The snapshots under `.impeccable/critique/` were untracked on 2026-10-02 (c6ee4f4ed) and are gitignored, so the snapshot files named in this brief are not in the repository.

### Still open

[P2] Ledger rows have no build-note link although 27 of the 29 have one. [P2] Result count changes are silent, with no live region. [P2] The no-match state keeps an empty camel stripe with no reset, and "All" does not clear search. [P2] At 390 the first screen is controls only (first lead h2 at 884px against 844). [P2] The index leads with tool volume and personal utilities. [P3] Ledger title links are 20px tall at 1024 and 1440 (WCAG 2.5.8 relevant, pre-existing). [P3] "Work" in the nav against "Projects" after the click, and field borders at 1.42:1 light and 1.51:1 dark (not in the diff, not re-measured).

As of 2026-11-02 the 2026-10-19 passes below closed or removed most of these. The ledger, the search, the sort select, the filter, the result count and the fields all left the route, and it took the one name Work. Title links inside headings remain on the four lead entries and the two write-ups, and their hit areas were not re-measured. All 34 projects have a `PROJECT_BUILD_NOTES` entry, against 31 of 33 on 2026-09-14.

### Corrected facts in this brief

Focus rings carried a 4px radius and a halo until this loop. Page height measured 3,539px at 1440 and 4,487px at 390 on 2026-09-14, so the 3,698px figure in the 2026-08-03 layout entry is history.

## Loop, 2026-10-19

Mode stays Experience. The dual-agent critique of all seven Catalog 97 routes (`2026-10-19T22-58-23Z__src-components-catalog97.md`, 28/40) scored this route's two P1s: the first screen was controls with the first lead card at y 877 against a 900px fold, and the route indexed the same 34 case studies as `/dashboards` through the same nine `classifyToolSlug` tabs, with 20 ledger rows carrying the identical role label. Isaac chose "Work's purpose first" on 2026-10-19, which reopens and replaces the two-tier split recorded on 2026-08-03 above.

### Decision, 2026-10-19

`/portfolio` is the curated story and `/dashboards` is the inventory. The route renders the first four projects in `PORTFOLIO_PROJECT_ORDER` as lead cards on saffron (Before You Buy, Investment Analytics Platform, Interchange IQ, News Pulse Dashboard, all with plates and build notes), then the Juno and Civitech write-ups on blue under "Where the product work came from", with each card's copy taken from the article excerpt, then the chocolate CTA. The search field, the sort select, the category filter, the `role="status"` count, and the thirty-row ledger are gone from this route, and the hero's lead paragraph points at `/dashboards` with the live count ("all 34 tools"). The h1 is "The work I'd show first, and the decisions behind it." (Isaac's pick from three options), and the unit-test anchor moved with it. The component is a server component again. `WORK_LEAD_COUNT` is exported so `page.tsx` builds its ItemList from the four rendered projects rather than all 34. Work cards still open the live tool and still carry "How I built it".

### Measured after the change

At 1440x900 the first lead h2 sits at y 778 (was 877) and the page is 3,439px; at 390 the first lead h2 is at y 647 (was 772) and the page is 4,127px with the job rows stacking through `c97-row-stack-sm`. One h1, one main, no horizontal overflow, zero contrast failures in either theme (lowest 4.99 on the 11px meta lines, which is the saffron-on-blue pair recorded before). Outline: h1 106.56px, four h2 at 32px, one h2 at 56px (`c97-poster-sm`, the same step the Home "Selected work" heading uses), two h3 at 26px. `impeccable detect` on the component returns `[]`. 174 Jest tests across the app, component, and constants suites pass and the eight `e2e/portfolio-shell.spec.ts` tests pass against the worktree server on port 3100.

### Still open after this pass

The h1 is still 106.56px and runs y 188 to 482, which the critique's other P1 names for `/dashboards` and the `layout` pass takes. The four names for this route (Work, Projects in the title, All projects on Home, work index on Contact) wait for the `clarify` pass. The lead cards' role labels still read "Full-Stack Developer & Designer" on two of four, from `caseStudies.ts`.

### Clarify pass, 2026-10-19

The route had four names: Work in the header and footer, "Isaac Vazquez Projects" in the document title and the ItemList, "All projects" on Home, and "work index" on Contact. It is Work in all of them now ("Isaac Vazquez Work | AI, Fintech and Analytics", "All the work", "the Work page"), and the metadata description says what the curated page holds. A tool landing still marks Dashboards current with no in-page way back to Work; with Dashboards as the inventory since the distill pass that is coherent, and adding a return link would be a change to the tool shell across every project route, so it was left alone and is recorded here rather than done.
### Layout pass, 2026-10-19

The h1 moved from `c97-poster` to the `c97-poster-sm` step in the same pass that took `/dashboards` down, so the two index pages share one heading size with each other and with the run headings. At 1440x900 the first lead card is at y 587 (was 778 after the distill and 877 before it); at 390 it is at y 568. Page height 3,248px at 1440 and 4,048px at 390.

## Harden pass, 2026-10-19

The content bands are named landmarks now. A `section` with no accessible name is not exposed as a region at all, so the bands whose heading always renders carry `aria-labelledby` pointing at that heading's `id`, and the two bands with no heading of their own on Writing carry a literal `aria-label` ("Featured writing", "Browse by topic"), as does the lead band on Work ("Projects"). Hero bands, the filter band, the vermilion bridge on Writing, and the closing CTAs stay unnamed on purpose, since they are not destinations a landmark list should offer. Zero dangling `aria-labelledby` references measured on every route. As of 2026-11-02 the "Browse by topic" band on Writing does carry its own `h2`, "Follow one thread through the archive.", which it has had since 2026-08-09, and it still takes its name from the `aria-label`.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 24/32 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Still open, with the options for each in the audit document:

- Before You Buy card opens on a disclaimer about Google that the card never explains (G1-C-003, my call)
- On a phone the Work cards print their plate last, while Home prints the same projects plate first (G1-C-004, my call)
