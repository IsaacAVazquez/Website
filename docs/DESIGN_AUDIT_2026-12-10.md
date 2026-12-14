# Design audit, December 10, 2026

I audited the design of the whole site as it stood on origin/main on December 10, 2026, which is 64 routes, and then fixed what was broken. The audit looked at each page the way a visitor meets it, in a browser at phone and desktop sizes in both themes, and it covered layout, the components, keyboard and screen reader behaviour, the states a page can be in, and whether each page does the job it is for. It did not look at article copy, which the voice review covers.

The short version is that 239 findings came back, 14 of them rated P1, and 136 are fixed on the branch `design/site-audit-2026-12-10`, 9 of those in part. Twelve of the 14 P1s are fixed. The other two are in the fantasy football models and I left them alone on purpose, since each one changes a documented model and deserves its own change. Another 103 items are written up at the end of this document for me to decide, and most of them are calls about how a page should look or what it should hold, which is why they were not fixed.

## How the audit ran

The first step was to measure every route once by script, so that the people reading the pages were not each re-measuring the same things. That meant the layout sweep at twelve sizes from 320 to 2560 pixels wide, the contrast sweep in both themes, axe-core on every route, a cold load of each page watching for console and hydration errors, and first-screen and full-page screenshots at 390 and 1440 wide. Seventy URLs were measured, since a few routes were sampled through more than one page, and none of them logged a console, page, or hydration error.

The routes were then split into eleven units of four to nine pages each. The money tools went first as a pilot with two independent assessors, one doing a design review from the screenshots and the source and one working from the measured evidence, because that unit had three known answers I could check the method against, and the evidence assessor found all three. The plan was to run every unit that way. The account's usage limit cut the run off four times over two days, so after the first cutoffs I changed the plan and ran the other ten units with one assessor each, who formed a view from the screenshots first and then read the measured evidence. That is a lighter method than the pilot's, and it means ten units have one reader's judgment behind their scores and not two.

Each assessor scored its pages on Nielsen's ten heuristics, four points each, and left out a heuristic where it did not apply, which is why some pages are scored out of 24, 28, 32, or 36. Each finding came with a selector, a viewport, a theme, and a measured value or a source line.

I then sorted every finding into one of three piles. A defect is something broken or below a rule the site already states, such as sideways overflow, low contrast, a touch target under 44 pixels, a control the keyboard cannot reach, a name a screen reader reads wrongly, a delete with no confirm, or a number the page computes wrongly. Those were fixed. A call is anything that moves content across the fold, changes a colour family, adds or removes content, or changes what a page is for, and those are listed for me. The third pile is anything already decided and recorded in a surface brief or in `docs/TODO.md`, which was left out.

## What the pages scored

These are the scores before any fix. I did not re-score the pages after the fixes, so there is no after column, and a score here is one assessor's reading and not a measurement.

| Page | Score | Page | Score |
| --- | --- | --- | --- |
| / | 24/32 | /nfl | 28/40 |
| /portfolio | 24/32 | /nba | 29/40 |
| /writing | 27/36 | /mlb | 26/40 |
| /dashboards | 27/36 | /golf | 28/40 |
| /about | 24/32 | /formula-1 | 30/40 |
| /resume | 25/32 | /fantasy-formula-1 | 27/40 |
| /contact | 26/32 | /premier-league and /la-liga | 29/40 |
| 404 | 25/32 | /world-cup-2026 | 30/40 |
| Header, footer, and search panel | 31/40 | /march-madness-2026 | 32/40 |
| /writing/[slug] | 26/36 | /score-pools | 27/40 |
| /writing/topics/[topic] | 19/28 | /earthquake-pulse | 31/40 |
| /search | 28/40 | /polling-aggregator | 29/40 |
| /now | 20/24 | /news-pulse | 29/40 |
| /changelog | 20/28 | /github-trending-pulse | 30/40 |
| /privacy and /accessibility | 20/24 | /tech-startup-tracker | 29/40 |
| /arcade | 34/40 | /bay-area-transit | 30/40 |
| /back-room/[discovery] | 31/36 | /frontier-models | 29/40 |
| /fantasy-football | 31/40 | /ai-dev-tools | 31/40 |
| /fantasy-football/draft-tracker | 31/40 | /agent-build-index | 34/40 |
| /fantasy-football/mock-draft | 34/40 | /decision-lab | 34/40 |
| /fantasy-football/best-ball | 28/40 | /enablement-assistant | 30/40 |
| /fantasy-football/best-ball/draft-tracker | 32/40 | /spacex-mission-control | 30/40 |
| /fantasy-football/weekly | 29/40 | /travel | 29/40 |
| /fantasy-football/waivers | 29/40 | /travel-deals | 29/40 |
| /fantasy-football/trade-calculator | 29/40 | /food-map | 30/40 |
| /investments | 27/40 | /museum-log | 29/40 |
| /investments/before-you-buy | 32/40 | /recipe-finder | 27/40 |
| /fintech-tools/budget-planner | 30/40 | /wine-cellar | 26/40 |
| /fintech-tools/offer-comparison | 27/40 | /blackjack-trainer | 32/40 |
| /fintech-tools/rent-vs-buy | 33/40 | /mba-internship-notifications | 28/40 |
| /fintech-tools/interchange-iq | 35/40 | | |

What I take from the table is that nothing on the site is in bad shape and nothing is finished either. Almost every tool sits between 26 and 34 out of 40, and the pages at the bottom of that range, which are the wine cellar, MLB, the recipe finder, investments, offer comparison, fantasy Formula 1, and score pools, are the ones where a serious finding landed.

## Findings by unit

| Unit | Findings | Fixed | Duplicates | Left for me | P1 | P1 fixed |
| --- | --- | --- | --- | --- | --- | --- |
| Designed pages and the frame | 17 | 5 | 0 | 12 | 0 | 0 |
| Reading and utility pages | 13 | 5 | 0 | 8 | 1 | 1 |
| Fantasy football, draft side | 7 | 4 | 0 | 3 | 0 | 0 |
| Fantasy football, in season | 11 | 5 | 0 | 6 | 2 | 0 |
| Investments and the calculators | 78 | 53 | 9 | 16 | 4 | 4 |
| US sports and racing | 15 | 11 | 0 | 4 | 1 | 1 |
| Leagues, tournaments, and pools | 15 | 7 | 0 | 8 | 2 | 2 |
| Live data dashboards | 25 | 15 | 0 | 10 | 1 | 1 |
| AI and space tools | 22 | 9 | 0 | 13 | 0 | 0 |
| Travel, food, and museums | 20 | 14 | 0 | 6 | 2 | 2 |
| Recipes, wine, blackjack, and the job tracker | 16 | 8 | 0 | 8 | 1 | 1 |
| Total | 239 | 136 | 9 | 94 | 14 | 12 |

The money tools have far more findings than any other unit because two assessors read them, and the nine duplicates are the findings both of them raised. Nine of the 136 fixed findings were fixed in part, where one half was a defect and the other half a call or a held file, and those nine appear again in the list at the end with what is left. That is how 94 unfixed findings become 103 rows there. One of the 94 did not reproduce when the fix agent went to change it. The investments fix also turned up and fixed two defects no assessor had reported, one of which was the edit field in the holdings table, which the fix agent measured at 1.16 to 1 contrast in the light theme before and 11.2 to 1 after.

## The P1 findings

Twelve of these are fixed, though the score pools one is fixed only in what the page says.

On /investments the research tabs collapsed to 44 pixels each on a phone with their labels running into each other, and the financial statements table showed no figures on a phone because its first column was wider than the scroller it sat in. I measured both myself before and after. The tabs went from 44 pixels each to between 61 and 92 pixels with every label fitting, and the first column went from 346 pixels in a 318 pixel scroller to 125 pixels.

On offer comparison the bars under each year were scaled to their own column, so a bigger number could draw a shorter bar, and with three offers the result tables scrolled sideways on a phone in a wrapper the keyboard could not reach.

Site search matched any fragment of any word, so "Josh Allen" returned 27 results and none of them contained "josh". Every word now has to match, which takes that search to the one post that names him.

/mlb in December still led with a green dot and "Regular season" and talked about tonight's games. It now reads as the final table once the season's data is complete, and it decides that from the data and not from today's date.

On /premier-league, /la-liga, and /world-cup-2026 the Back button did not close the club drawer, which is part of a bigger problem covered in the next section.

Every sample game on /score-pools is locked, so a first-time visitor cannot enter a pick. The page now says the sample fixtures are finished and what a visitor can do. The fixtures themselves still carry August 2026 kickoffs in the snapshot, which is a data change I did not make.

The map on /bay-area-transit put about 45 unnamed Tab stops in front of the station finder. The markers are out of the Tab order now, and the list beside the map is the keyboard path to every station.

On /museum-log one tap on a card's "Visited" button erased the visit with its rating and note, and the "Log visit" buttons had accessible names that left out their visible words. The button asks before it erases now.

On /wine-cellar the form's example text read as saved data, so editing a bottle with no producer showed "Biondi-Santi 2018, Tuscany, $120" as if it were mine.

The two I did not fix are both in fantasy football and both are model logic. The weekly board's tiers measure each gap as the next row's expert average minus the previous row's, on the assumption that the board is sorted by that average, and FantasyPros' weekly order is not, so some tier heads print drops that are not there. The code is `src/lib/fantasyWeeklyTiers.ts`. The trade calculator prices a few thinly ranked rest-of-season rows at 0.0 with a range of 0.0 to 0.0 and still counts them under expert consensus, and Puka Nacua in PPR was one of them on the day of the audit, at overall rank 253. The code is `src/lib/fantasyTrade.ts`. Both are documented in `docs/FANTASY_DRAFT_MODEL.md`, so I think the fix for each belongs in a change that updates that document too.

## The Back button

This is the finding I would not have guessed at. On thirteen pages, clicking a control that changes the query string and then pressing Back did not go back, because the URL bounced straight to the state I had just left. Two assessors caught it on the league pages and on golf, and when I measured every page that keeps its state in the URL, seven more had it (/formula-1, /fantasy-formula-1, /earthquake-pulse, /polling-aggregator, /github-trending-pulse, /tech-startup-tracker, /frontier-models), and then /museum-log and /bay-area-transit after that.

The cause was the same line in each page's client. The client read its state from the URL when the URL carried a parameter and fell back to a prop from the server when it did not. After Back to the bare URL no new server render arrives, so that prop still named the state just left, and the client wrote it straight back into the URL. The shared hook that writes the URL was doing what it was told. The fix was to read the state from the URL alone and treat a bare URL as the default, and the fix came with a test on each page. I measured all thirteen after the fix and each one goes back and stays back. On /nfl, /nba, /mlb, and /spacex-mission-control the drawer's history handling was fixed in the same pass, so Back closes a drawer and closing a drawer does not leave it in the URL for a reload to reopen.

/fantasy-football, /fantasy-football/best-ball, /fantasy-football/weekly, /food-map, and /decision-lab replace the URL instead of adding to history, so Back leaves the page there. That looks deliberate and I left it.

## What else was fixed

On the designed pages the fixes were small. The Dashboards search returns focus to the field after Clear search, its stamp no longer sits right-aligned on a phone, and its placeholder fits the field. The portrait control on /about is named by its visible words.

On the reading pages, a wide table in an article now sits in a named region the keyboard can focus and scroll, which Safari's engine never allowed before. The lists on /now, /privacy, /accessibility, and the search tips have their bullets back, which the base reset had been dropping from a list that was indented for them. The end mark's accessible name starts with the "-30-" it shows. /arcade sends focus to the board when a run starts.

On fantasy football the phone-size switches now have names that contain the short label they show, the weekly board's search has the same clear button the other boards have, the Mark available toggle is named by its visible words, the add and drop result is announced, and focus no longer falls to the page when a sixth player is added to a trade.

On the money tools, beyond the P1s, the fixes cover touch targets, table headers and definition lists that axe flagged, chart and tooltip layering that now reads the stacking tokens, the shared button's spacing, which was off the spacing scale, a Reset on rent versus buy that asks first, and line lengths on Before You Buy.

On the sports pages, team buttons are named by their visible text, the My teams panel has a heading at the right size and a picker sorted by name, golf shows "Not played yet" for rounds after the current one, the Formula 1 standings tables sit in named focusable regions, and fantasy Formula 1 says the season is complete, tells me why a price I typed was rejected, and asks before Reset clears a team with locked picks. The World Cup bracket's click targets cover the full width of each box now, and clearing a team no longer drops focus.

On the data dashboards, the earthquake tabs have a roving tabindex and arrow keys, several unnamed or unreachable scroll regions are named and focusable, the News Pulse parser no longer joins two feed blocks into one run-on summary, the frontier models chart stopped repeating tick labels, the enablement assistant stopped overwriting a saved team when I added the next one, and SpaceX mission cards are named by their visible text.

On the personal tools, deleting a stop, a journal entry, or a flight quote on /travel asks first, as does deleting a tasting or a bottle on /wine-cellar and removing a meal on /recipe-finder. /travel-deals no longer prints "Over by $800 (-133%)", the food map's markers are out of the Tab order, a one-finger swipe that starts on the map scrolls the page on a phone, and the popup's close button is a full-size target, /food-map and /museum-log have loading states, and the job tracker says the feed could not be reached where it used to print the browser's own "Failed to fetch".

## What is held for other work

Twelve findings sit in files that an open pull request or branch is already changing, so I held them. The 320 pixel overflow on the league pages, their row button names, and a margin stack are in the three football files the league strip branch is changing in pull request #715. The investments stock search, the score pools fixture drawer, the recipe finder's main client, the blackjack table, and one transit panel are in pull request #714. Three Interchange IQ findings are in pull request #711. Each is in the list below with its pull request, and each should be picked up once that work merges.

## What the checks said

On the branch as committed, the type check and the full lint both exit clean, the full Jest suite passes at 562 suites and 5,395 tests, and the production build succeeds.

The layout sweep on the new build reported 8 fails against 4 before the fixes. Four are the league strip overflow at 320 pixels, which is held. One was new and mine, where a screen-reader-only header the fix added to the holdings table sat outside its scroller and made /investments 38 pixels too wide on a phone. I fixed that, and a rerun of the whole sweep on the final build on December 13 reported 7 fails, which are the four held ones and the three on Home described next. The other three are the Home page's primary action, "See the work", which now ends below the first screen at 1280 by 800 and 1440 by 900. This branch does not touch Home, and the first measurements, taken before pull request #713 merged, had no such failure. That pull request put my name in the Home h1, which I think is what made the hero taller, though I did not measure main on its own to prove it. Whether the hero gets shorter is a look call that I list below.

The contrast sweep reports three failures, all on the 404 page in the light theme, and all three are the script misreading that page's layered text, which an assessor measured at 8.22 to 1. It ran on every route but the job tracker, whose network never goes idle for the script.

The Chromium browser tests ran against the new build, 453 of them. On the first run 447 passed, 3 were skipped, and 3 failed, and all three failures were one pattern I had written too loosely in the fantasy football spec while updating it for a renamed button, so that "PPR" also matched "Half PPR". With that pattern narrowed the spec's 26 tests pass. CI runs only the Chromium project on a pull request, and it passed there on the final commit. On December 13 I ran the other four projects, Firefox, Safari's engine, and the two phone profiles, against a build of the final commit. Of those, 1,574 tests passed, 232 were skipped, and 6 failed. Five of the six are two tests that already fail in Safari's engine on this Mac on main, the keyboard navigation test and the AI dev tools sideways scroll. The sixth was the weekly board's search on the phone Safari profile, which failed once and then passed 43 reruns out of 43, and I did not find out why it failed that once.

A separate review of the branch's diff, done by a reader who had not written any of it, looked hardest at the URL state changes, the delete confirms, search, the article table wrapper, the renamed controls, and the shared stylesheets. It reported no bug in any of those and three small problems elsewhere, which are fixed. The job tracker's new "could not be reached" message also caught errors raised after a successful response, the fantasy Formula 1 reset question stayed up after every lock was removed, and the rent versus buy reset stayed armed while I kept editing, so one later press would have wiped those edits. After that change I reran the type check, the full lint, and the full Jest suite, which passed with the same 562 suites and 5,395 tests. The build and the Chromium browser tests passed on the final commit in CI.

## What I did not check

The plan called for more than the run delivered, and the gaps are worth stating. Ten of the eleven units had one assessor and not two. No separate refuter re-measured each P1. The fix agents reproduced each defect before changing it, and I re-measured the two investments P1s, the Back button on every page named above, and the investments overflow myself, and the rest of the P1 fixes rest on the fix agent's own before and after measurement and on the tests. The pages were not re-scored after the fixes. Nothing was checked on a real phone or with a real screen reader. Firefox and Safari's engine ran the browser tests, and Safari's engine ran the layout sweep at two sizes, but no assessor looked at a page in either one. The branch has not been merged with the commits that landed on main after it was cut. Those are data refreshes, and a trial merge shows no conflict.

One finding needs a real device before anyone acts on it. In headless Chromium at phone size the food map's tiles show thin seams between them, the cause is not proven, and the likely repair is in a shared map rule that /bay-area-transit also uses.

## Calls left for me

Each row is a finding that was not fixed, or was fixed in part. Where a call and a held file overlap, the row says so. "My call" means the repair changes how a page looks or what it holds. "Needs its own change" means the repair is in a model, a data builder, a dataset, or an asset. "Held" means an open pull request is changing the file. "Part fixed" means the defect half is fixed and what is left is a call. The size column is the assessor's severity. Where a row has no options listed, the last column says what it needs.

Three things that are not in the tables belong on the same list. The first is the Home fold described above. The second is one decision that covers five panels. The header search panel, the fantasy player drawer and compare modal, the score pools fixture drawer, and the job tracker's edit dialog all let the page scroll behind them, which was a deliberate change on October 2, 2026, and two assessors read it as a defect because the panels are marked modal. Either the panels lock the page or they stop calling themselves modal. The third is the job tracker's warning notice, which is drawn with a thick coloured border down one side.

### Designed pages and the frame

| Id | Page | Size | What the audit found | Status | Options or what it needs |
| --- | --- | --- | --- | --- | --- |
| G1-C-003 | / and /portfolio | P2 | Before You Buy card opens on a disclaimer about Google that the card never explains | My call | Options: (a) lead the summary with what it is, "A concept for Google Finance that shows what one more stock would do to the portfolio you already have", and keep the not-affiliated line on the tool page only, where before-you-buy-client.tsx:158 already prints it; (b) keep the disclaimer but move it after the description sentence; (c) leave as is. |
| G1-C-004 | /portfolio | P3 | On a phone the Work cards print their plate last, while Home prints the same projects plate first | My call | Options: (a) at the one-column breakpoint order the plate before the title (CSS order or grid areas on .c97-row-stack-sm in this band) so it matches Home; (b) keep plate-last but move the year beside the title; (c) leave as is, since the plate does group with its own card. |
| G1-C-005 | /writing | P3 | Archive header says 256 pieces while the filter and status line say 258 | My call | Count the same set in both places. Either the status line counts the archive when no filter is active ("256 of 256") or the header counts posts.length and says the two featured pieces are above it. |
| G1-C-006 | /writing | P3 | "Clear search" also resets the category and length | My call | Options: (a) relabel to "Clear search and filters" and say "No writing matches that search and filter" when a filter is active; (b) clear only the query, and offer a second "Show all categories" when the category is the cause; (c) leave as is. |
| G1-C-007 | /writing | P3 | Archive rows print no date | My call | Options: (a) add the short dateline the featured pair already uses ("2 Nov 2026") to the row meta, checking the phone width the 2026-08-03 layout entry measured; (b) add a month heading every time the month changes; (c) leave as is. Check the backdated-posts question in TODO.md before choosing (a) or (b). |
| G1-C-011 | /about | P3 | On a phone a footnote jump has no way back to the sentence | My call | Options: (a) add a small return link in each note ("Back to the text") pointing at an id on its reference, shown only at the one-column breakpoint; (b) on a phone, render each note directly under the paragraph that cites it instead of in one block; (c) leave as is. |
| G1-C-012 | /resume | P3 | The sheet's email, LinkedIn, and GitHub are plain text | My call | Options: (a) make the email a mailto link and the two profiles external links, styled as the sheet's text so print is unchanged (check against the Cloudflare email obfuscation call in TODO.md); (b) keep the sheet inert as a print object and add the email and LinkedIn to the right rail beside "Get in touch"; (c) leave as is. |
| G1-C-013 | /resume | P3 | Civitech mark prints as a pale square on the dark sheet | Needs its own change | The Civitech mark is a pale tile on the dark sheet, and it needs a transparent version of the asset. |
| G1-C-014 | /contact | P3 | LinkedIn and GitHub on the card only show as links on hover | My call | Options: (a) underline all three address links at rest, keeping the email larger as the primary; (b) underline LinkedIn and GitHub only under (hover: none); (c) add a small arrow or "opens in a new tab" mark after each, which also covers the open new-tab item in the brief; (d) leave as is. |
| G1-C-015 | /this-page-does-not-exist | P3 | The 404's way back starts on the fold at 1440x900 and below it at 320 | My call | Options: (a) reduce the sheet's bottom padding or the --c97-sp-6 gap before .ways (not-found.module.css:127) so the row clears 900px; (b) move the ways back inside the sheet under the lead; (c) leave as is, since the header covers recovery. The change is in not-found.tsx and not-found.module.css beside NotFoundNote, so coordinate with #714, which edits the note. |
| G1-C-016 | frame | P2 | The footer has no link to About or Contact, and files Résumé under Elsewhere | My call | Options: (a) Pages lists all seven header pages in header order, and Résumé moves out of Elsewhere; (b) keep Pages short but add Contact (and About) to it; (c) leave the footer and give /about a closing line with a Contact link like the other designed pages. |
| G1-C-017 | frame | P3 | Search dialog is aria-modal but lets the page scroll it out of view | Needs its own change | This was deliberate. Commit 9316f7a2f on October 2, 2026 stopped these panels from locking page scroll. Whether a panel marked modal should let the page scroll is one decision for all five places the shared hook is used. |

### Reading and utility pages

| Id | Page | Size | What the audit found | Status | Options or what it needs |
| --- | --- | --- | --- | --- | --- |
| G2-C-002 | /writing/[slug] | P2 | Desktop line length runs to about 100 characters | My call | Owner's call, since the brief's 2026-09-14 decision kept body size and measure but its 2026-11-02 status says that decision described the earlier page. Options: (a) cap .c97-article p, li, blockquote at about 70ch and leave code, tables and images on the full column, (b) raise the desktop body step to 17 or 18px so the same column holds about 85 to 90 characters, (c) keep it as it is. |
| G2-C-003 | /writing/[slug] | P3 | Desktop code blocks reserve a 57px empty band above the first line | My call | Size the room from the button instead of the scaling spacing step, for example paddingTop calc(44px + 2 * var(--c97-sp-1)), so it is the same 60px or so at every width. |
| G2-C-005 | /writing/topics/[topic] | P2 | The control that reveals 70 of 100 posts reads as row metadata | My call | Options: (a) set the summary as .c97-sectionlink, the underlined link Back to writing uses, (b) set it as a .c97-btn-ghost so it reads as a button, (c) add a leading plus or arrow glyph and a rule above it so it separates from the last row's meta. Any of these keeps the details element and its keyboard behaviour. |
| G2-C-006 | /writing/topics/[topic] | P3 | Rows are 225px tall at 1440 because the excerpt is held to a narrow column | My call | Options: (a) let the excerpt run to the 720px --c97-column so it takes two lines, (b) clamp the excerpt to two lines on desktop, (c) keep it and solve length with the start-here band the brief already holds open. |
| G2-C-008 | /search | P3 | Result lists stop at 50 with no way to see the rest | My call | Add a Show more button that requests the next page (the API already accepts limit up to 100; add an offset), or change the line to say the top 50 are shown and suggest adding a word or a filter to narrow. |
| G2-C-010 | /changelog | P3 | The running log stops at September 24, 2026 | My call | Options: (a) add entries for October to December, (b) print "Last entry September 24, 2026" next to the h1 so the gap is stated instead of discovered, (c) reword the lede and the /now pointer so they do not promise a running log. |
| G2-C-011 | /changelog | P3 | Each entry's category word repeats its first tag chip | My call | Options: (a) drop a tag that equals the category, (b) set the category as the entry's kicker on its own line above the title and keep the chips with the date, (c) drop the category word and let the chips carry it. |
| G2-C-012 | /arcade | P2 | The board and its timer do not fit the screen during play at 390x844 or 1440x900 | My call | Options: (a) on Start, scroll the cabinet so its bottom edge meets the viewport bottom (scrollIntoView block end, instant under reduced motion), (b) move the timer bar between the HUD and the board so it stays with the top rows, (c) shorten the intro on a phone (the two-line kicker and four-line tagline take about 380px above the cabinet). |

### Fantasy football

| Id | Page | Size | What the audit found | Status | Options or what it needs |
| --- | --- | --- | --- | --- | --- |
| 3a-C-002 | /fantasy-football/draft-tracker | P2 | Shared player drawer and compare modal are modal but leave the page scrolling behind them | Needs its own change | The same decision as G1-C-017. |
| 3a-C-003 | /fantasy-football/draft-tracker | P3 | The stale-source status prints three times around the room | My call | Keep the stale state in the freshness line and in the one place it changes what the user can do. Either drop the page notice and let the rail's Draft Outlook block carry 'paused', or keep the page notice and give the rail block a one-line pointer. On setup, say what is ready in terms of the dated board ('The Sep 9 board is loaded, consensus only') instead of 'Published rankings are ready.' |
| 3a-C-004 | /fantasy-football/draft-tracker | P3 | A finished room with a stale source leaves the left column empty | My call | Options for the owner. Draw the pick grid at the page's width in the left column once the draft is complete, with player names as the mock draft's recap does (DraftPickGrid names), and leave the roster in the rail. Or collapse the work layout to one column when complete. Or leave it, since the stale source is a seasonal state. |
| 3b-C-001 | /fantasy-football/weekly | P1 | Tier cliffs and breaks are computed from out-of-order source averages, so tier heads print drops that do not exist | Needs its own change | Model logic in `src/lib/fantasyWeeklyTiers.ts`. It needs its own change that also updates `docs/FANTASY_DRAFT_MODEL.md`. |
| 3b-C-005 | /fantasy-football/waivers | P2 | A waiver target can't be marked available from the list | My call | Options: (a) put the existing Mark available toggle on each waiver row, so the row and My team share one state; (b) make the row's player name a button that fills My team's search and moves focus there; (c) leave the list read-only and say in the My team copy that targets are added through its search. |
| 3b-C-007 | /fantasy-football/trade-calculator | P1 | A player the experts barely ranked is priced at 0.0 with a zero-width range | Needs its own change | Model logic in `src/lib/fantasyTrade.ts`. It needs its own change that also updates `docs/FANTASY_DRAFT_MODEL.md`. |
| 3b-C-008 | /fantasy-football/trade-calculator | P2 | Changing scoring hides the built trade without saying so | My call | Carry the give and get players into the new format when each is on its board, naming any that are not. If per-format saves stay, print one line in the ledger saying this format keeps its own trade and the PPR one is saved under PPR. |
| 3b-C-009 | /fantasy-football/trade-calculator | P3 | The two lean verdicts are not mirrors | My call | Title leans-side-a Leans the other way, matching Leans your way and the clear-edge pair. |
| 3b-C-011 | /fantasy-football/trade-calculator | P3 | On a phone the first search box sits more than a screen down | My call | (a) Keep the note's first sentence and fold the rest into a details under it on phones. (b) Move the note below the ledger beside How the estimate works on phones. (c) Leave it and accept the scroll. The disclosure stays on the page in every option. |

### Investments and the calculators

| Id | Page | Size | What the audit found | Status | Options or what it needs |
| --- | --- | --- | --- | --- | --- |
| G4-A-007 | /investments | P2 | A change to one retirement age silently rewrites the other two | My call | Hold the dependent fields and mark the edited field invalid with one line ('Current age has to be under the retirement age of 65'), or apply the bump on blur and say so in a status line with an undo. |
| G4-A-008 | /investments | P2 | The retirement verdict is off screen while its inputs are edited | My call | Options: (a) make the verdict column sticky above 1100px; (b) pin a one-line readout ('41 of 100, needs attention') under the section rail while the planner inputs are on screen; (c) on a phone print the verdict above the six inputs; (d) leave it. |
| G4-A-011 | /investments | P2 | A phone shows price and day before the position's value | My call | Options: (a) on a phone put Holdings and P/L ahead of Day; (b) fold Edit and Remove into one menu so two more columns fit; (c) print each row as two lines under 640px; (d) leave it, since the pinned actions were a deliberate fix on 2026-08-06. |
| G4-A-019 | /investments | P3 | Saved plans can share a name and a summary | Needs its own change | Refuse or suffix a duplicate name, and add annual savings to the row summary. |
| G4-A-020 | /investments/before-you-buy | P2 | A ticker typed and tabbed away from is shown but not used | Held | Held. It needs `StockSearch.tsx`, which pull request #714 is changing. |
| G4-A-024 | /investments/before-you-buy | P3 | The two purchase columns of the worst-days table are off screen on a phone | My call | Drop the year from the Day column and tighten the cell padding under 480px so five columns fit, or add an edge fade on the scroller. |
| G4-A-026 | /investments/before-you-buy | P3 | The setup cannot be shared or bookmarked | My call | Options: (a) keep buy=, amount=, and vs= in the query string through src/lib/searchParams.ts as the other dashboards do; (b) persist them with the draft; (c) leave it as a demo that always opens on the worked example. |
| G4-A-028 | /fintech-tools/budget-planner | P2 | Deleting an expense is immediate, with no confirm and no undo | My call | Show a one-line status in the ledger head after a delete ('Deleted Rent, $1,850. Undo') for a few seconds, or reuse the Reset month inline confirm on the row. |
| G4-A-037 | /fintech-tools/offer-comparison | P2 | The answer is never on screen while the offers are being edited | My call | Options: a one-line sticky summary under the section head ('Startup leads by $166,496 over 4 years') that stays in view while the inputs scroll; at 1280 and wider, put the year table beside the inputs with the inputs stacked per offer; or move the verdict and the 4 year total above the inputs, with the year detail below. |
| G4-A-040 | /fintech-tools/offer-comparison | P3 | The breakdown table orders and aligns differently from the inputs and the year table | My call | Options: reorder COMPONENTS to the input order; give both tables the same column widths so the two read as one ledger; or merge the breakdown under the year table as a collapsible detail per offer. |
| G4-A-041 | /fintech-tools/rent-vs-buy | P2 | The buyer's line starts at $0, so year one shows a jump that is not there | My call | Plot the engine's own month-0 buyer net worth as the Today point (sale value after selling costs less the loan), or, if the $0 start is meant to say 'the down payment is spent', label that point and draw the first year dashed so it does not read as growth. |
| G4-A-042 | /fintech-tools/rent-vs-buy | P2 | On a phone the scenario comparison hides its answer columns and breaks headers mid-word | Part fixed | The headers no longer break in the middle of a word. Stacking the comparison under 640 pixels is left as a look call. |
| G4-A-047 | /fintech-tools/rent-vs-buy | P3 | The scenarios panel is drawn in a different visual language from the rest of the route | My call | Options: draw the name field as the route's tinted input cell with the blue focus ring, and the Load and Remove actions as the route's mixed-case text buttons; or keep the panel's look and only redeclare the field's rule to the route's ink so the red reads as nothing. |
| G4-A-048 | /fintech-tools/interchange-iq | P3 | The volume range message prints '$1.0k' | Held | Held. Interchange IQ is being changed in pull request #711. |
| G4-A-049 | /fintech-tools/interchange-iq | P3 | The saving in the verdict is measured against the most expensive processor | Held | Held for pull request #711. Options: add a 'Your processor today' select and compare the cheapest against it; compare against the next cheapest instead of the priciest; or keep the priciest and name it as the range ('up to $13,856.88 a year, against PayPal'). |
| G4-B-027 | /fintech-tools/interchange-iq | P3 | The verdict live region re-announces a 30-word sentence on every slider step | Held | Held. Interchange IQ is being changed in pull request #711. |
| G4-B-028 | shared | P3 | StockSearch suggestion options are Tab stops at the end of the page | Held | Held. It needs `StockSearch.tsx`, which pull request #714 is changing. |

### Sports, leagues, and pools

| Id | Page | Size | What the audit found | Status | Options or what it needs |
| --- | --- | --- | --- | --- | --- |
| 5a-C-001 | football-shared | P2 | Same game printed in two orders and two time zones on one page | My call | For the three US leagues pass an away-first order to FixtureLedger (or label the home side with '@'), and format PersonalTeams kickoffs through fixtureFormat.ts so both print one zone. The zone choice itself is the open call in TODO.md 'Time zones' (soccer#5); this finding is about two kickoff zones for the same game, which that item does not cover. |
| 5a-C-002 | football-shared | P2 | Saved favourites push the standings two screens down | My call | Options: (a) keep the disclosure closed by default and show a one-line summary of the next game per favourite in the summary; (b) print each favourite as one row (team, record, next game) with the rest behind the team's drawer; (c) move the block below the standings; (d) keep as is, since the copy promises 'ahead of the league standings'. |
| 5a-C-005 | /nfl | P3 | 'Playoff line, tied at the line' reads as a stutter | My call | Options: 'Playoff line, level on record', 'Playoff line, tied on record', or 'Playoff line, decided by tiebreak'. |
| 5a-C-012 | /formula-1 | P3 | Off-season page never names the champion | My call | Options: (a) once every round is complete, print 'Champion' in the leader's gap cell and add '· Kimi Antonelli champion' to the status line; (b) leave 'Leader' and add one off-season sentence under the status line; (c) swap the standfirst's 'next Grand Prix' clause for 'the latest Grand Prix' when no race is upcoming. For the dates, print the race day on the strip card or label the strip date as the weekend start. |
| 5b-C-002 | /premier-league | P2 | Club buttons and ladder marks: visible text is not in the accessible name | Held | Held. The row button names are in `LeagueTableBoard.tsx`, which pull request #715 is changing. The ladder marks are in `PointsLadderChart.tsx` and should change in the same pass so both names match. |
| 5b-C-003 | /premier-league | P2 | Page overflows sideways at 320px because of the goals strip | Held | Held. The overflow is in `GoalsPulseStrip.tsx` and `league-table.css`, which pull request #715 is changing. |
| 5b-C-004 | /premier-league | P2 | Saved teams open by default and push the standings 1,300px down | My call | Options: (a) keep the disclosure closed on load and show a one-line summary in the summary row ('3 teams, next: Arsenal v Bournemouth Sat 13 Dec'); (b) compact each team to one line with its next game only and put the rest behind the team link; (c) move the block under the board. Option (a) keeps today's first screen intact. |
| 5b-C-005 | /la-liga | P2 | La Liga says Matchday 23 while clubs have played 16 | Needs its own change | The matchday number comes straight from the snapshot, and the out-of-order 23 is in `goalsPerMatchday` in `src/data/laLigaSnapshot.json`. It needs a change to the data builder, and the strip's axis label is in a file held for pull request #715. |
| 5b-C-006 | /premier-league | P3 | Kickoff times in two time zones on one page | My call | Pick one zone for every time on the sports routes (the visitor's own zone, or one named zone) through the shared fixture formatter, and print the record in the W-D-L order the table uses. |
| 5b-C-007 | /premier-league | P3 | Margin and gap stack under the closed My teams disclosure | Held | Held. The margin stack is in `league-table.css`, which pull request #715 is changing. |
| 5b-C-012 | /march-madness-2026 | P2 | First screen shows the picks as if they were the result | My call | Options for the owner, all keeping the picks as made: (a) add the outcome to the kicker, e.g. 'Picks made March 17, 2026 · Michigan won the title on April 6'; (b) head the bracket's last column 'Region pick' instead of 'Champion'; (c) mark each pick that lost with a small 'lost' tag on the drawn bracket. Option (a) is one line and leaves the layout alone. |
| 5b-C-013 | /score-pools | P1 | Every sample game is locked, so the sample cannot be used to try the flow | Part fixed | The page now says the sample games are finished. The fixtures still carry August 2026 kickoffs in `scripts/data/scorePools.manual.ts` and `src/data/scorePoolsSnapshot.json`, so the sample needs new dates before anyone can try a pick. |
| 5b-C-015 | /score-pools | P2 | Clear deletes a locked pick that can then never be set again | Held | Held. It needs `fixture-detail-drawer.tsx`, which pull request #714 is changing. |

### Data dashboards

| Id | Page | Size | What the audit found | Status | Options or what it needs |
| --- | --- | --- | --- | --- | --- |
| 6a-C-006 | /earthquake-pulse | P3 | Epicentre plot is a dot field with no map or longitude cue | My call | Options: (a) add one faint static coastline path under the dots; (b) add longitude labels (180°, 90°W, 0°, 90°E) and two or three region words in the axis type; (c) keep the plot abstract and rewrite the caption to say plainly that the dots trace the plate boundaries and that the log names each place. Separately, inset the plot by a dot radius so edge dots are not clipped. |
| 6a-C-007 | /polling-aggregator | P2 | Approval chart's December endpoint is one poll, labelled as the current figure | Needs its own change | The approval trend's last month is a single poll. The repair is in the snapshot builder under `scripts/`, which this audit did not touch. |
| 6a-C-010 | /news-pulse | P2 | Coverage matrix columns are single headline words, not topics | Needs its own change | The coverage matrix's topics are tokens taken from headlines. Changing how topics are made is a change to the method. |
| 6a-C-012 | /news-pulse | P3 | Outlet columns hold a recency slice, so two outlets show one headline each | My call | Options: (a) page per outlet, the newest N of each (for example 4) with a per-column 'more'; (b) keep the recency slice but say so in the column heads ('1 of the newest 24'); (c) under All sources show one time-ordered list with outlet tags, and keep columns only for a single source. |
| 6a-C-013 | /news-pulse | P3 | Lead banner can be a video promo that does not name its subject | My call | Options: (a) pick as representative the clustered headline whose title does not start with a filler word and shares the most tokens with the rest; (b) prefer the headline from the outlet with the most headlines in the cluster; (c) keep the first article but strip a leading 'Watch:' or 'Live:' label for the banner. |
| 6a-C-014 | /github-trending-pulse | P2 | Saving a repository pushes the list down under the pointer | My call | Render RepositoryShortlist after the list (or in a column beside it from 1024px) so saving never moves content above the pressed row; if it stays on top, keep it collapsed to one line ('3 saved, compare') that opens on demand. |
| 6a-C-018 | /tech-startup-tracker | P3 | Treemap tiles are mostly unlabelled colour | My call | Options: (a) a compact key under the chart listing each sector with its total and its top two names; (b) label tiles down to a smaller size with an abbreviated name and valuation, and on a phone label the top five; (c) on a phone replace the treemap with one stacked bar per sector, which reads at 334px. |
| 6a-C-020 | /tech-startup-tracker | P3 | The default sort, Momentum, is defined only at the foot of the page | My call | Options: (a) one muted line under the sort group ('Momentum: recent, large rounds first. How it is scored' linking to the notice); (b) make Valuation the default and keep Momentum as an option; (c) a definition on the button through aria-describedby plus a visible tooltip. |
| 6a-C-024 | /bay-area-transit | P3 | Map station labels collide with the zoom control, the edge, and the basemap's own labels | Needs its own change | Map labels collide with the controls and the basemap's own labels. A basemap without labels needs a new host in the Content-Security-Policy, in a file pull request #714 is editing. |
| 6a-C-025 | /bay-area-transit | P2 | The 'Your stations' band pushes the departure board to the fold | Held | Held for pull request #714. Options: (a) move the band under the board in the right column, where 'Save Embarcadero' sits next to the station it saves; (b) collapse it to one line ('Save Embarcadero · Commute view') until a station is saved; (c) keep it on top only once the visitor has saved a station. |
| 6b-C-002 | /frontier-models | P2 | Clicking or tapping a chart dot gives no visible result | Part fixed | A click on a dot now scrolls the opened row into view. A touch label for the dots would be new content and is left as a call. |
| 6b-C-003 | /frontier-models | P2 | Two pairs of provider colours are hard to tell apart | My call | Move Meta and Mistral to hues clear of their neighbours (for example a teal or a magenta), or add a second channel such as a shape per provider or direct labels on the selected and extreme points. |
| 6b-C-004 | /frontier-models | P3 | Column sort is not kept in the URL | My call | Options: add sort and dir parameters through the route's existing navigate/state helpers so a link carries the order, or leave sort local and accept that it resets. |
| 6b-C-005 | /frontier-models | P3 | Disclosure sentence gets uneven line spacing on phone | My call | Drop the min-height and inline-flex on .frm-jump inside .frm-disclosure (inline links in running text are exempt under WCAG 2.5.8), or move the two links to their own line where a 44px row is natural. |
| 6b-C-006 | /frontier-models | P3 | Workload table loses the model name when scrolled on phone | My call | Make the model cell position sticky with left 0 and the sheet background, as the route's own table pattern would allow. |
| 6b-C-008 | /ai-dev-tools | P3 | Shortlist table drops the tool name when scrolled on phone | My call | Make the row header sticky (position sticky, left 0, route paper background) in project-workspace.css, which every page that shares .pw-table would pick up. |
| 6b-C-009 | /agent-build-index | P3 | Archive table repository links are 17px tall on phone and scroll out of view | Part fixed | The repository links are 44 pixels tall on a phone now. Sticky rank and repository columns are left as a call. |
| 6b-C-010 | /agent-build-index | P3 | Archive prints the same snapshot in another zone and format, with unexplained gaps | My call | Options: print the archive stamps in Pacific with the source line's long date format; or keep UTC (the week boundary is UTC) but say so once in the archive note and add a sentence that weeks with no successful observation have no edition. |
| 6b-C-012 | /decision-lab | P3 | Saved bets table hides score, verdict, and actions off screen on phone | My call | Options: order the columns Bet, Score, Verdict, then the four inputs and actions; or under 640px print each bet as a short ruled block (name, score and verdict, inputs on one line, Load and Remove) instead of a wide table; or keep the table and make the Bet column sticky. |
| 6b-C-013 | /decision-lab | P3 | Matrix shows five unlabelled circles and no scale | My call | Options: a one-line caption under the figure (open circles are the other presets, the solid lines are the ship gates at confidence 60 and impact 65), small preset initials beside each circle, or end ticks at 0 and 100; or leave the matrix as a picture of the stamp and accept it. |
| 6b-C-016 | /enablement-assistant | P3 | Phone team table hides adoption status and resolved share | My call | Under 640px order the columns Team, Adoption, Resolved, then Surface and Toolchain, or make the Team cell sticky; the route test reads row headers, so keep Team as the row header either way. |
| 6b-C-017 | /enablement-assistant | P3 | View and intake answers are not kept in the URL | My call | Options: put view (and optionally the intake answers) in the query string through the shared searchParams helpers so a reload and a link restore them; or keep it in memory and accept that this demo resets. |
| 6b-C-020 | /spacex-mission-control | P3 | Card pad and location are cut off on every card | My call | Let the two facts wrap to two lines, or print pad and location as one fact on its own row so it has the card's full width. |
| 6b-C-021 | /spacex-mission-control | P3 | Empty launch tracker sits between the masthead and the manifest | My call | Options: move the tracker below the manifest; or keep it up top only once something is followed, with a Follow control in the drawer as the way in. |
| 6b-C-022 | /spacex-mission-control | P3 | Console band and print sheet paint 27 hex values outside the route palette | My call | Declare the console values as --sx-console-* beside the palette at the top of the file and point the band at them; leave the print block as is or alias it the same way. |

### Personal tools

| Id | Page | Size | What the audit found | Status | Options or what it needs |
| --- | --- | --- | --- | --- | --- |
| 7a-C-004 | /travel | P3 | Placeholders read as filled-in values | My call | Options: lighten the placeholder toward the label tone while keeping 4.5:1, prefix the examples with 'e.g.', or leave as is. |
| 7a-C-007 | /travel-deals | P2 | Quote comparison pushes the calculator down the first screen | My call | Options: move FlightQuoteComparison under the fare check or after the playbook; or keep it where it is and zero its block margins inside .td-page so only the grid gap applies; or fold it into the Cash or points disclosure, which already holds the 1.4 cent baseline. |
| 7a-C-008 | /travel-deals | P3 | Phone gauge labels collide and 'Departure' reads as a fare label | Part fixed | The typical tick no longer runs into its label on the narrow gauge. Whether Departure gets a kicker or moves is left as a call. |
| 7a-C-011 | /food-map | P2 | Restaurant collection select pushes the map below the first screen | My call | Options: move it into the chip strip beside Reset as a third filter group; move it into the list head next to 'Filter by name or cuisine' as a list view switch; or keep it where it is and set its label in the route's mono label style. |
| 7a-C-012 | /food-map | P3 | Saved and visited marks show nowhere on the board | My call | Options: a small 'Saved' or 'Visited' mark in the stub's top row beside the number; a second ring on a saved pin; or leave it to the collection filter. |
| 7a-C-013 | /food-map | P3 | Popup close button is 24x24 on phones and repeats the detail | Part fixed | The popup's close button is a 44 pixel target now. Dropping the popup is left as a call. |
| 7a-C-014 | /food-map | P3 | Thin seams across the map tiles at 2x on phones | Needs its own change | Seen in headless Chromium only, with the cause unproven. The likely repair is in the shared `.c97-basemap` rule that /bay-area-transit also uses, so it needs a check on a real device first. |
| 7a-C-018 | /museum-log | P2 | Trip finder sits above the catalog and pushes the first ticket to the fold | My call | Options: move the trip finder into the rail under Top liked; put it at the end of Discover after the grid; or keep it and drop its rules and block margins so it costs one line. |
| 7b-C-001 | /recipe-finder | P2 | Card and plan buttons' names do not contain their visible text, and Save flips its name | Part fixed | Remove meal is named by its visible words and the meal now. The card's Save and Plan meal buttons are in `recipe-finder-client.tsx`, held for pull request #714. |
| 7b-C-002 | /recipe-finder | P2 | Plan meal scrolls to the plan but leaves focus on the card | Held | Held. It needs `recipe-finder-client.tsx`, which pull request #714 is changing. |
| 7b-C-003 | /recipe-finder | P2 | Clear pantry and Remove meal have no confirm and no undo | Part fixed | Remove meal asks before it removes now. Clear pantry is in `recipe-finder-client.tsx`, held for pull request #714. |
| 7b-C-004 | /recipe-finder | P3 | On phone the first recipe card sits past one and a half screens | My call | Options: (a) under 640px, fold the quick adds behind a 'Quick adds' disclosure once the pantry has an item; (b) add a 'See N matching recipes' jump link under the pantry field on phone; (c) shorten the lede on phone and move the staples sentence under the count line. |
| 7b-C-007 | /wine-cellar | P2 | The shelf section pushes the cellar book below the fold | My call | Options: (a) move the shelf section under the book; (b) collapse it to its 'N bottles on hand' line and a disclosure while the shelf and wishlist are both empty; (c) make it a third view beside the log instead of a band above it. |
| 7b-C-008 | /wine-cellar | P3 | The cork button's name does not include its visible text | Not reproduced | The fix agent found the cork's drawn text already hidden from screen readers, so nothing changed. |
| 7b-C-009 | /blackjack-trainer | P2 | Focus drops to the page on every deal and settle, and a deal announces nothing | Part fixed | The progress view's focus is fixed. The table's focus on deal and settle and the deal announcement need `TableView.tsx`, held for pull request #714. |
| 7b-C-010 | /blackjack-trainer | P3 | On phone the Progress tab wraps alone onto a second row | My call | Options: (a) shorten the labels on phone (Table, Chart, Count, Progress) so they fit one row; (b) a 2x2 grid of tabs under 480px; (c) a sideways-scrolling strip with the selected tab kept in view. |
| 7b-C-011 | /blackjack-trainer | P3 | The running line says '1 of 1 decisions' and '+1 units' | Held | Held. It needs `TableView.tsx`, which pull request #714 is changing. |
| 7b-C-013 | /mba-internship-notifications | P2 | The desktop board shows two and a half of its five columns | My call | Options: (a) at 1100px and up, collapse empty columns to a narrow labelled strip with their count so five fit; (b) put the to-do rail above the board on desktop too, giving the board the full 1,080px; (c) keep the scroll and add an edge fade with a 'More columns' button that scrolls the board. |
| 7b-C-016 | /mba-internship-notifications | P3 | On a first visit every role is new | My call | Options: (a) on a first visit, mark everything seen silently and start counting from the next visit; (b) show 'First visit, new roles count from here' instead of the number; (c) keep it as is. |
