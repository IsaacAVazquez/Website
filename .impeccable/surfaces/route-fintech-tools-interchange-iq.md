---
version: 1
slug: "route-fintech-tools-interchange-iq"
primary_target: "route:/fintech-tools/interchange-iq"
related_targets: ["src/app/fintech-tools/interchange-iq/interchange-iq-client.tsx","src/lib/interchangeIq.ts"]
---

Updated on 2026-09-28 by the responsive pass. The rates note at the foot of the page sets left like the rest of the page, since centred text inside a left-anchored 54ch box sat off the page's centre, and the view nav's margin reset that swallowed its stack's gap is gone.

# Interchange IQ surface brief

Checked against the code on 2026-11-02.

Scope. The `/fintech-tools/interchange-iq` route, rendered by `src/app/fintech-tools/interchange-iq/interchange-iq-client.tsx` over the pricing engine in `src/lib/interchangeIq.ts`.

Visitor mode. Operate. The visitor is working through their own numbers, so scanability and correct math come before expression.

Audience. Someone comparing flat-rate card processing against interchange plus (IC+) pricing for their own monthly volume, ticket size and card mix, who will read the caveats and check whether the totals hold up.

Visual world. Since 2026-10-12 the route owns its design inside the site frame (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`, archetype Calculator), so judge it against the "Project routes" section of `DESIGN_CHECKLIST.md` and the redesign section at the end of this brief, not against Catalog 97. The header, the footer, and the build-note strip are still the shell's. The 2026-09-14 loop below predates the redesign, so its colours, token names, and contrast figures are history.

## Loop, 2026-09-14

The pre-fix snapshot is `2026-09-14T21-34-08Z__route-fintech-tools-interchange-iq.md` at 21/36 (58%, Acceptable) with 1 P0 and 3 P1, heuristic 9 scored n/a. It is closed now. As of 2026-11-02 the file is no longer tracked. `.impeccable/critique/` has been gitignored since `15d032051` on 2026-10-02, `c6ee4f4ed` untracked the file the same day, and git keeps it at `.impeccable/critique/2026-09-14T21-34-08Z__route-fintech-tools-interchange-iq.md` in `97a335c16`. The fixes landed in `83807a4f`. No post-fix critique snapshot was taken, so the evidence below is the post-fix computed-value sweep, where 22 of 24 checks across the four group 3 surfaces passed on the first run and all four checks on this route passed.

### What was fixed, with measured evidence

The breakeven card contradicted the table every time it showed (the P0). At 390 and 1440 in both themes it now reads "At your current card mix, Stripe IC+ costs less than Stripe flat at every ticket size, so there is no breakeven to find," followed by the volume floor and the fee disclosure, and the old "never beats" wording is gone. The debit row named the wrong regulation and showed a rate the engine does not charge. It reads "Debit (Reg II) / 35.0% / ~0.25% + $0.22" now, and "Reg E" is absent from the page. The caveats card says the IC+ totals leave out network and assessment fees. The slider readouts measured 4.44:1 on the tool rail in light mode, and they measure 4.85:1 light and 6.51:1 dark now at 13px weight 600, because they use the new `--home-signal-ink` token.

### Decisions not to re-litigate

IC+ totals leave out card network and assessment fees, and the page discloses that in the breakeven card and the caveats, so do not add a fee model (Isaac, 2026-09-14). A new `--home-signal-ink` token, #BF3B16 in light and #FF6B3B in dark, carries signal-coloured text on tool rails, so the brand accent `--home-signal` stays #C93F19 and nobody should darken the accent itself to fix rail contrast. (Stale as of 2026-10-12. Both tokens were deleted in the 2026-09-27 close-out, and the route's colours are the `--iq-*` properties in `interchange-iq.css`.)

### False positives worth not re-deriving

The tool meta chip "·" dividers measure 2.06:1 light and 2.46:1 dark, but they are `aria-hidden` decoration and not text a reader needs. Aborted `_rsc` requests during in-page navigation on the dev server are Next.js cancelling prefetches, and they showed on other group 3 routes in the sweep. `critique-storage latest` on a `route:` target closes the snapshot it reads, so read snapshots by filename or with `trend`.

### Still open

The "Learn about card mix" info button measures 18 by 18px, under the 44px project floor. The range inputs are 6px tall, which the sweep measured and left unchanged. The 15 advisory detector findings for inline 13px, 11.5px and 10.5px font sizes in the client are still there. Entry is slider-only, with no typed value and no "what I pay today" baseline. Touch devices, a production build and a screen reader were not checked this loop. As of 2026-11-02 the "what I pay today" baseline is the one item here still missing. Every slider has had an exact number field beside it since 2026-10-05 (`19c3f0e6c`, PR #574), and since the 2026-10-12 redesign the info button is 44 by 44px, each range input is 44px tall, and the client sets no inline font sizes. As of 2026-12-10 the baseline is on the page too, as the "Compare a processor quote" section.

## Redesign, 2026-10-12

The route left Catalog 97's print shop layout in stage 2 of the project-sovereign work (branch `design/g4-fintech-calculators`). Its genre is a processor pricing calculator, with Stripe's pricing calculator and a merchant statement as the references.

### Decisions

The page is a title row (the h1 and one sentence), the calculator, and a short primer at the end. At 960px and wider the four slider and number pairs sit in a 22rem input column headed "Your business" with Reset beside the heading, and the card mix (the three card types with their shares and rates, and the "Learn about card mix" help) sits under the two card-mix sliders, since it is the reading of those two inputs. The info button is now 44 by 44px and each range has a 44px row. On the right the verdict prints first ("Stripe IC+ and Checkout.com tie" at the defaults), with one sentence giving the cheapest monthly fee and what it saves against the priciest processor a month and a year, then the "Monthly fee breakdown" statement, then the Stripe flat versus IC+ breakeven track and its sentence. Under 960px and on paper it is one column with the verdict first, the inputs next, and the statement after them; the DOM keeps the inputs first, and the wrapper around the verdict and statement turns into `display: contents` there. As of 2026-10-22 a payment channel select and a contracts checkbox sit above the sliders, the verdict at the defaults is "Stripe wins on published rates", and the breakeven section prints only with assumed contracts on online checkout, as "Payment channel and published rates, 2026-10-22" at the end of this brief describes.

The statement is the merged breakdown. Every processor is one row on a shared scale with its model tag, its bar, its monthly fee in Fragment Mono, and a "Cheapest" mark on every processor tied for cheapest, and each row is a native disclosure that opens to its per-transaction average, its effective rate, and its pricing note. The meta line "7 options · N transactions a month · sorted cheapest first" prints once above the rows. As of 2026-10-22 the rows are only the processors in the comparison, four flat-rate rows and "4 options" by default, and a flat-rate row's pricing detail ends in a "Rate source" link. The primer is three short paragraphs (interchange, flat rate against interchange plus, and the caveats, word for word) and the educational note, word for word, once.

Colour is the route's own `--iq-*` properties on `.iq`, a cool white page with a slate ink, one blue for inputs and focus, a green for cheapest, and an amber for the breakeven marker, with a dark story under `.dark .iq`. The root redeclares `--c97-ink`, `--c97-ink-2`, `--c97-surface`, `--c97-rule`, `--c97-field`, and `--c97-accent`. No added typeface, Archivo with tabular numerals and Fragment Mono for the statement's fees.

### Cut, and not to be restored

The poster hero and standfirst, both plates, the readout trio (the cheapest fee is the statement's top row, the savings moved into the verdict, and each effective rate is in its row), the in-page nav with three links to one anchor and the Flat-rate and Interchange-plus view filter behind it, the separate "Monthly fee breakdown" band, the separate breakeven band, the three bordered primer cards, the role="img" fee statement signature, and the seams.

### Pinned, and kept

`data-testid="interchange-iq-shell"` (now the route root), the h1, "Monthly volume" as the range's label with `aria-valuenow`, the exact-field labels and the out-of-range message, Reset with `aria-label="Reset all inputs to defaults"`, "Learn about card mix" and its help text, "Monthly fee breakdown", the meta line, the two "Cheapest" marks, the verdict text, the no-breakeven sentence settled on 2026-09-14, and the IC+ disclosure and educational note word for word. The route test changed in three places. The view-switch test lost its nav click and is now "expands card-mix help and resets inputs", because the nav and its filter were cut. The order test reads `.iq-verdict` and `.iq-statement` instead of `.c97-stat-value` and `.c97-iq-statement`. And the default render now also checks seven statement rows, each with an effective rate. As of 2026-10-22 several of these read differently, each changed with its test in `0f0fccae3` and `5e277bd07` (PR #637). At the defaults the verdict is "Stripe wins on published rates", the meta line counts four options, one Cheapest mark prints, and the default render checks four statement rows. The no-breakeven sentence's second half, the IC+ disclosure, and the educational note were reworded, and "Payment channel and published rates, 2026-10-22" below has the current wording.

### Verified state, 2026-10-12

The route suites pass with the shared suites. `tsc --noEmit` and eslint on the changed files are clean. In Chromium, the fintech test in `e2e/product-surfaces.spec.ts` and the route's `all-projects` and `project-routes` tests pass against the dev server and a production build. `contrastSweep.mjs` reports no failures in either theme and `layoutSweep.mjs` reports 0 fail; its orphan-row reviews are the two cheapest rows, whose bar takes its own line under 640px on purpose. On the production build at 1440x900 the first input sits at y415 against y683 before and the verdict at y329, with the whole statement on the first screen; at 390x844 the verdict is at y425 and the first input at y670 against y761. A keyboard walk from the top reaches Reset, each range and its exact field, "Learn about card mix", and the statement rows; ArrowRight moves the volume by $1,000, and Enter and Space open and close a statement row. Under reduced motion the chevron transition collapses. A Chromium print keeps the inputs' exact values, the statement, and both notes.

Not checked: WebKit and Gecko prints, a screen reader, touch devices. Still open from 2026-09-14 is a "what I pay today" baseline. As of 2026-12-10 the "Compare a processor quote" section is that baseline, as "Statement and quote comparison, 2026-12-10" at the end of this brief describes.

### Corrected after the merge, 2026-10-12

The title sentence says six card processors, since the engine prices seven options from six companies and Stripe is two of them, flat rate and IC+. The meta line keeps "7 options", which counts the rows. As of 2026-10-22 that count follows the comparison, four by default and seven with assumed contracts on online checkout.

Every statement row opens for a print. A closed disclosure prints its summary only, so the paper carried seven fees with no per-transaction cost or effective rate, both of which printed on every row before the redesign. The client listens for `beforeprint`, opens the closed rows, and closes the ones it opened on `afterprint`, so a row the visitor opened stays open. It is the same effect Rent vs. Buy uses for its input groups.

The caption under the breakeven track prints the breakeven to the cent, as the sentence above it does. It used to round to a whole dollar, and a breakeven only exists up to 16% credit and never passes $0.83, so the caption read "$0" or "$1" under a sentence that said "$0.35".

Under 640px the Cheapest mark takes a line of its own under the bar, and the first line is the name, the fee, and the chevron. The mark only has width on the cheapest rows, so on the fee's line it set those fees about 83px left of the rest and left "Checkout.com" about 66px at 320px, which ran it into the fee. The name has about 161px there now. Those widths are computed from the CSS and were not measured in a browser. An empty mark is `display: none` under 640px, so the other rows get no third line.

The route has three suites now, with `interchange-iq-css.test.ts` holding the phone rules, and the client test covers the title count, the caption, and the print rows. None of this was run in a browser or printed, so the statement at 320px and a real print still need a look.

### Payment channel and published rates, 2026-10-22

PR #637, merged on 2026-10-22, changed the calculator in `0f0fccae3` and `5e277bd07`, and the client and engine tests changed with them. The input column opens with a "Payment channel" select (Online checkout, or In person, card present) and an "Include assumed custom contracts" checkbox above the four slider pairs. The checkbox starts unticked, and Reset puts both controls back. The select is a 44px field with a 1px border in the text colour on the page colour, unlike the tinted exact fields, and the checkbox row is 44px tall.

With contracts off, the comparison is the four flat-rate processors at their published rates for the chosen channel, which are Stripe, Square, Shopify with its $29 monthly Basic plan counted in, and PayPal. At the defaults the meta line reads "4 options · 588 transactions a month · sorted cheapest first", the verdict reads "Stripe wins on published rates", and one Cheapest mark prints. With contracts on and online checkout chosen, the three interchange-plus rows return, the verdict ends "under these assumptions", the meta line counts seven, and the "Stripe flat vs Stripe IC+" section prints with its track. The engine prices contracts and the breakeven for online checkout only, because its interchange estimates are not split by channel. With In person chosen and the box ticked, the hint under the checkbox says so and no contract rows print, and with online checkout it says custom markups are illustrative assumptions that exclude network and assessment fees.

Each flat-rate row's pricing detail ends in a "Rate source" link to that processor's US pricing page, which opens in a new tab. The no-breakeven sentence ends "The IC+ markup is an assumed custom contract, and the IC+ totals here leave out card network and assessment fees, so real IC+ costs run higher.", the note under the track starts "Stripe IC+ uses an assumed custom contract", and the caveats paragraph says "IC+ requires an individual quote" where it used to name a $250k volume floor. The educational note says processor fees were checked on 2026-10-22 (`PROCESSOR_RATES_AS_OF` in `src/lib/interchangeIq.ts`) on the linked US pricing pages, that Shopify includes its $29 monthly equivalent on annual billing, and that hardware, optional add-ons, international cards, and refunds are excluded, and it still says "For educational purposes only."

The client test pins the new default ("Stripe wins on published rates", the "4 options" meta line, one Cheapest mark, and four statement rows), "six card processors" in the title sentence, and a breakeven caption check that turns contracts on first. PR #637's description records, for its six tools together, the full Jest run, lint, TypeScript, and the production build passing, Chromium checks at 320 and 1440 pixels in both themes, and a route layout sweep with zero failures from 320 through 2560 pixels, with Firefox and WebKit outside that pass. It does not say which of those checks opened this route, and this entry was written from the code on 2026-11-02.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 35/40 on Nielsen's heuristics before any fix, from the design assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Still open, with the options for each in the audit document:


### Statement and quote comparison, 2026-12-10

PR #711 adds a "Compare a processor quote" section between the calculator and the primer, and a link with the same words under the title sentence that jumps to it and moves focus to its heading. It is the "what I pay today" baseline this brief has listed as open since 2026-09-14. The visitor enters one month from a statement, meaning card sales, the transaction count, transaction fees paid, and monthly and other fees paid, then a competing quote, and "Compare fees" prints a heading with the difference for that month ("The quote would cost $86.20 less that month"), a table of paid against quoted fees with fees as a share of sales, and one sentence that splits the quote into its fees on sales and its fees on the transaction count. The quote's pricing is a select with Flat rate and Interchange plus. With Interchange plus the rate and fee labels read "Markup on sales (%)" and "Markup per transaction ($)", and a ninth field takes the interchange and card network fees the statement itemizes, which the estimate carries over unchanged and which the form holds at or below the transaction fees paid.

The section stands apart from the calculator above it. It reads none of the sliders, the payment channel, or the processor rates, it keeps its numbers in the page's state only, and it sends nothing. `statementComparison.ts` does the math in whole cents with integer arithmetic and rounds each charge once on the monthly total, and `formatFee` moved into `feeStatement.ts` so both parts of the page print dollars the same way. The fields carry IDs and no names, so a submit before the page hydrates puts no amounts in the URL. An edit to any field clears the result, and a new result takes focus on its heading.

The two fieldsets sit side by side from 768px on screen and stack below that and on paper. Each field is 44px tall on the route's field colour with a bottom rule, the button is the route's input blue and swaps to an outline on hover, and the result opens under a 2px rule with no box around it. On paper the section prints only once a comparison exists, and the button and the jump link do not print.

Pinned by the client test are the link's name and `#compare-quote`, the section's name as a region, the seven flat rate field labels, "Compare fees", the result heading's wording and its focus, the two fee rows, and the result clearing after an edit. `statementComparison.test.ts` holds the flat quote, the carried interchange fees, and the rounding. The route's `lastmod` in `src/lib/sitemap.js` is 2026-12-10.

Verified on 2026-12-10 in Chromium, on a production build of the branch with its own `npm ci`. The route's five suites, `route-stylesheets.test.ts`, and `sitemap-consistency.test.ts` pass, and `tsc --noEmit` and eslint are clean. `contrastSweep.mjs` reports no failures in either theme, and with a result on the page the section's lowest text contrast measured 6.1:1 in light and 8.27:1 in dark. `layoutSweep.mjs` reports 0 fail across its twelve sizes. Its reviews on the new section are the scroll margin on the h2, which holds because the header does not stick, and an orphan row on the form, which is the button on a row of its own under the two fieldsets. The first input is at y512 at 1440 by 900, and at 360 by 800 the verdict is at y560 and the first input at y844, with no horizontal overflow and every control in the section at least 44px. A flat rate comparison and an Interchange plus comparison printed the totals worked out by hand, the limit message on the carried fees showed, Tab put a 2px focus ring on the link and the button, Enter in a field submitted the form, and a print with a comparison kept the section in one column.

WebKit and Gecko, a print on paper, a screen reader, and touch devices were not checked.

Fixed on December 15, after the pull requests it waited on merged. The volume range message prints "$1,000 and $500,000" (G4-A-048). The verdict's second sentence names the priciest processor as "the most expensive option here" and no longer calls the difference a saving (G4-A-049, the least-change option, open to Isaac). The visible verdict is a plain paragraph, and a screen-reader-only status repeats the winner and its fee 600ms after the last change (G4-B-027).

Settled on 2026-12-24 by the site audit fixes. A page scroll that starts on a slider puts the slider back (`useScrollSafeSlider`). In a contrast theme the bars, the ticket mark, and the track's outline take the text colour, and the breakeven mark takes the link colour so the two marks still differ. The payment channel dropdown sets a height, because desktop Safari ignores its minimum.
