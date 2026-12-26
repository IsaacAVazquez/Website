# Easter eggs

This is the running list of every hidden or playful thing on the site, meaning anything a visitor can stumble into that the page doesn't announce. Two header components hold most of the site-wide ones, the back room additions mostly live in `src/components/discoveries/`, and the rest are spread across the dashboards and other pages, so without a list it's easy to break one in a redesign or forget it exists. When a change adds, alters, or removes an easter egg, it updates this file too. Last checked against the code on 2026-10-02, and the Konami code and stamp knock entries were checked again on 2026-10-12. The Konami code, humans.txt, and the two kicker note entries were checked again on 2026-10-13, after the fantasy football redesign took the poster type off the two draft trackers' setup titles, so on a fantasy page the code moves only the footer and the build-note strip, where the page has one. Seven more were added on 2026-10-21, the 404 note, the end mark, the homer note, the drill launch, the worn-in stamp, four search answers, and the future vintage. Every entry was checked against the code again on 2026-11-02. Ten more ideas were built on 2026-12-10, which added the splitting tens note, the already there note, the not a recipe answers, the fifteen each note, the printer's slug, the lost feed toast, the hello header, Monet's birthday and the teapot's, and the ISAAC ticker, and put two more scanner addresses on the 404 note.

Most of the site-wide ones mount from the header, which is on every route. `src/components/catalog97/Catalog97Header.tsx` renders `Catalog97Monet` (the painted hovers and Monet's birthday) and `Catalog97EasterEggs` (the Konami code, the console note, the stamp with its knock and its worn-in count, the proof marks, the safelight, the tab title, the lost feed toast, and the printer's slug). The reduced-motion guard under the Motion heading near the end of `src/app/catalog97.css` cuts every transition and animation inside `.c97-page` to 0.01ms, so each entry below says what's left when motion is reduced.

## At a glance

| Easter egg | Where | Trigger | Touch screens | Code |
| --- | --- | --- | --- | --- |
| Visit receipt | Footer, every route | Follow Print receipt | Yes | `discoveries/VisitReceipt.tsx`, `lib/visitReceipt.ts` |
| Site transit map | Site search | Search take me somewhere | Yes | `discoveries/SiteTransitMap.tsx` |
| Isaac's scouting report | Fantasy rankings board | Search Isaac or Isaac Vazquez | Yes | `fantasy/IsaacScoutCard.tsx` |
| After-hours gallery | Home and About portraits | See all five painters, then follow The gallery is open | Yes | `discoveries/PortraitControls.tsx`, `PainterGallery.tsx` |
| Article commentary | Three build articles | Activate the -30- end mark | Yes | `discoveries/ArticlePostscript.tsx`, `lib/articlePostscripts.ts` |
| 1997 homepage | Site search | Search 1997 | Yes | `discoveries/RetroHome.tsx` |
| Registration puzzle | Footer, every route | Activate the printer registration mark | Yes | `discoveries/RegistrationGame.tsx` |
| Website tasting note | Wine Cellar | Inspect the cork three times | Yes | `discoveries/WineCork.tsx` |
| Portrait painters | `/`, `/about` | Hover the portrait's section, click the portrait or Another painter to change painter | Yes, by tapping the portrait or the button | `Catalog97Monet.tsx`, paint reveal block in `catalog97.css` |
| Monet name by time of day | Header, every route | Hover or focus the name | Only as a stuck hover on `/` | `Catalog97Monet.tsx`, Monet block in `catalog97.css` |
| Painted collage plates | `/` | Hover a dashboard plate | No | `Catalog97Collage.tsx`, `Catalog97Home.tsx` |
| Konami code | Every route but `/arcade` and `/spacex-mission-control` | ↑ ↑ ↓ ↓ ← → ← → B A | No, it needs a keyboard | `Catalog97EasterEggs.tsx`, `konami.ts` |
| Console note | Every route | Open the browser console | Not applicable | `Catalog97EasterEggs.tsx` |
| Footer rubber stamp | Footer, every route | Click the footer wordmark | Yes | `Catalog97EasterEggs.tsx` |
| Stamp knock | Footer, every route but `/arcade` | Stamp the wordmark six times inside three seconds | Yes | `Catalog97EasterEggs.tsx` |
| Worn-in stamp | Footer, every route | Stamp the wordmark a hundred times, counted across visits | Yes | `Catalog97EasterEggs.tsx` |
| Press-proof marks | Every route | Hold Option or Alt | No, it needs a keyboard | `Catalog97EasterEggs.tsx` |
| Darkroom safelight | Every route | Flip the theme toggle five times inside four seconds | Yes | `Catalog97EasterEggs.tsx` |
| Away tab title | Every route | Switch to another tab | Yes | `Catalog97EasterEggs.tsx` |
| Night shift title | Every route | Switch to another tab between midnight and 5am | Yes | `Catalog97EasterEggs.tsx` |
| Hidden search answers | Header search, `/search` | Search one of a few exact phrases | Yes | `src/app/api/search/route.ts` |
| The arcade | `/arcade` | Reached from the Konami or stamp toast, or search | Yes | `src/app/arcade/` |
| 30 lives | `/arcade` | ↑ ↑ ↓ ↓ ← → ← → B A | No, it needs a keyboard | `ArcadeClient.tsx`, `konami.ts` |
| Teapot | `/teapot` | Visit the address | Yes | `src/app/teapot/route.ts` |
| humans.txt | `/humans.txt` | Visit the address | Yes | `public/humans.txt` |
| SpaceX liftoff | `/spacex-mission-control` | Have the page open when the countdown hits T-0 | Yes | `MissionControlHero.tsx`, `liftoff.ts` |
| Drill launch | `/spacex-mission-control` | ↑ ↑ ↓ ↓ ← → ← → B A | No, it needs a keyboard | `MissionControlHero.tsx`, `konami.ts` |
| Early kicker note | `/fantasy-football/draft-tracker` | Draft a kicker or defense in round 1 or 2 | Yes | `src/lib/draftEarlySpecialistNote.ts` |
| Second kicker note | `/fantasy-football/draft-tracker` | Draft a second kicker or a second defense | Yes | `src/lib/draftEarlySpecialistNote.ts` |
| Homer note | `/fantasy-football/draft-tracker` | Draft four players from one NFL team | Yes | `src/lib/draftEarlySpecialistNote.ts` |
| The "-30-" end mark | `/writing/[slug]` | Read to the end of a post, then press the mark | Yes | `ArticleEndMark.tsx`, `catalog97.css` |
| The 404 note | 404 page | Visit `/coffee`, `/admin`, `/dashboard`, `/secret`, or a few others | Yes | `src/components/NotFoundNote.tsx` |
| Future vintage | `/wine-cellar` | Type a vintage later than this year | Yes | `wine-cellar-client.tsx` |
| Halftone split | 404 page, some `/writing` cards | Hover a halftone field | No | `catalog97.css` |
| Splitting tens | `/blackjack-trainer` | Split a pair of tens | Yes | `blackjack-trainer/TableView.tsx` |
| Already there | `/bay-area-transit` | Choose the same station for both ends of the commute | Yes | `bay-area-transit/CommutePanel.tsx` |
| Not a recipe | `/recipe-finder` | Search cereal, ice cubes, boiled water, or takeout | Yes | `recipe-finder-client.tsx` |
| Fifteen each | `/score-pools` | Type 15 into both score fields of a pick | Yes | `fixture-detail-drawer.tsx` |
| Printer's slug | Every route but `/resume` | Print the page | Yes | `Catalog97EasterEggs.tsx` |
| Lost the feed | Every route | Lose the connection with the page open | Yes | `Catalog97EasterEggs.tsx` |
| Hello header | Every page response | Read the response headers | Not applicable | `src/proxy.ts` |
| Monet's birthday | Header, every route | Visit on 14 November | Yes | `Catalog97Monet.tsx`, Monet block in `catalog97.css` |
| Teapot's birthday | `/teapot` | Visit on 1 April | Yes | `src/app/teapot/route.ts` |
| Ticker ISAAC | Stock search on `/investments` and `/investments/before-you-buy` | Search Isaac or Isaac Vazquez | Yes | `investments/StockSearch.tsx` |

## Portrait painters

Hovering anywhere in the portrait's section on the home page or /about shows a 150px circle of a painted version of the headshot that follows the pointer. Clicking the portrait hands it to the next painter, from Monet (the default), to Van Gogh, to Seurat, to Hopper, to Lichtenstein, and back to Monet. The choice lives on the element, so a reload or a navigation resets it to Monet, and each painting downloads the first time someone hovers it. The pointer-following reveal runs only where hover is real and motion is welcome. The explicit Another painter control shows a still full painting on any screen, and on a touch screen or with reduced motion a tap or click on the portrait itself does the same. Seeing all five painters opens the after-hours gallery link.

The paintings are rendered ahead of time from `public/images/headshot-home.webp` into `public/images/home/headshot-<painter>.webp`, Monet by `scripts/paint_impressionist.py` and the other four by `scripts/paint_headshot.py`. Both renderers were removed again after the 2026-11-09 refinement and can be restored from git history (commit 6bc0cb9d0), which holds the versions that made the current Monet, Seurat, Hopper, and Lichtenstein files. Van Gogh's file is older and came from the commit fa4849574 version. Adding a painter means a render, an entry in `PAINTERS` in `src/lib/siteDiscoveries.ts` (which `Catalog97Monet.tsx`, `PortraitControls.tsx`, and `PainterGallery.tsx` all read), a museum label in `LABELS` in `PainterGallery.tsx`, and a `[data-c97-painter]` rule in `catalog97.css`.

## Monet name by time of day

Hovering or tabbing to "Isaac Vazquez" in the header turns the letters into a window onto a Monet, with the edges roughened into brushstrokes by the `#c97-monet-brush` SVG filter and the canvas drifting slowly behind them. The painting depends on the visitor's local hour when the page loaded, from Impression, Sunrise in the morning (5:00 to 10:59), to Water Lilies at midday (11:00 to 16:59, and for anyone without JavaScript), to Houses of Parliament, Sunset in the evening. It doesn't change if the hour turns while the page is open. On a phone, tapping the name goes home, so it only shows as a stuck hover when you're already on `/`. With reduced motion the drift stops and the painted letters stay.

## Painted collage plates

The three dashboard plates in the home collage each reveal a painted version under a hover circle, with the launch pad (to /spacex-mission-control) in Van Gogh, the transit plate (to /bay-area-transit) in Seurat, and the matchday plate (to /premier-league) in Hopper. The painters are set in `Catalog97Home.tsx` and the images came from `scripts/paint_plates.py`, which was removed on 2026-10-01 and is in git history (commit fa4849574). The plates are still links, since the painted layer never takes the pointer, and they don't cycle painters. Hover only, and with reduced motion the plates stay as photographs for the same reason the portrait does.

## Konami code

Typing ↑ ↑ ↓ ↓ ← → ← → B A anywhere except /arcade and /spacex-mission-control, which answer the code themselves (see 30 lives and the drill launch below), throws the page out of register for six seconds. On the pages still printed with the poster classes, meaning the seven designed routes and the 404, the poster type jitters off its overprint, the offset shadows jump, the halftone dots swell, and the sheets shift a few pixels and tilt. The utility pages, the topic pages, and the articles set their titles in display type and carry none of those classes, so there the sheets and bands shift and tilt, the footer with them, and nothing else moves. A project route owns its design and for the most part prints without those classes, so there the footer and the build-note strip, where the route has one, slip and tilt, and little else moves. A saffron toast in the bottom left reads "Out of register" and "You found the code. The press needs a few seconds to line back up, and the arcade is open in the meantime.", with a button to the arcade and a close button. Esc closes it, and it closes itself after 12 seconds unless it's hovered or focused. It stacks on `--c97-z-toast`, so an open drawer or dialog covers it. Keys typed into form fields, modifier combos, held-down repeats, and keys the page has already handled don't count, and /arcade is skipped because the arcade answers the code itself (see 30 lives below). With reduced motion it becomes a still misprint with no movement, which shows on the poster type, the offsets, and the halftone, so on a utility page, a topic page, an article, or a project route that has none of them only the toast shows. The styles are under "Easter eggs" in `catalog97.css`, and they reach `.c97-poster`, `.c97-poster-sm`, `.c97-offset`, `.c97-halftone`, the sheets and bands inside `main`, and the footer.

## Console note

Once per full page load the console gets a styled note that opens with "Hi, thanks for opening the console." and goes on to how the site is built and tested, with a link to the repo. It doesn't repeat on client navigation. The code calls it as `window.console.log`, since the production build strips a plain `console.log` (`removeConsole` in `next.config.mjs`).

## Footer rubber stamp

Clicking or tapping the wordmark in the footer presses it and stamps a smaller copy in the overprint ink where you clicked, halftoned and tilted at random, fading over 2.4 seconds, with at most five on the sheet at once (`MAX_IMPRINTS`). A pointer cursor on the wordmark is the only hint. With reduced motion the press is skipped and the stamp appears and disappears without animating.

## Stamp knock

Six stamps on the footer wordmark inside three seconds (`KNOCK_STAMPS` and `KNOCK_WINDOW_MS`) knock the page out of register the same way the Konami code does, for the same six seconds, so on a project route it is the footer and the build-note strip that move. The toast reads "Out of register" and "You stamped hard enough to knock the press out of line. It needs a few seconds to settle, and the arcade is open in the meantime.", with the same two buttons. It's the way into that effect for a phone, since the code needs a keyboard. Slower stamps only stamp, and after a knock it takes six fresh stamps to do it again. On /arcade the wordmark still stamps but never knocks the press, since the toast would only point back at the page the visitor is already on.

## Worn-in stamp

Every stamp on the footer wordmark also counts toward a lifetime total kept in localStorage under `c97-stamps-v1` (`STAMPS_KEY`), so it carries across visits and pages in the same browser. The hundredth stamp (`WORN_IN_STAMPS`) gets a toast that reads "Worn in" and "That's your hundredth stamp, counting every visit from this browser. The rubber is worn in now, and it will keep printing.", with only a close button. It fires once, since the count keeps climbing past it. When the hundredth stamp is also the sixth of a knock, the knock's toast keeps its place and the milestone passes quietly. Clearing site data resets the count.

## Press-proof marks

Holding Option or Alt on its own, outside a form field, prints proof marks over the page, meaning crop marks at the corners, registration targets top and bottom, a four-ink colour bar, and a slug line like "Proof 1 · /about · 28 Sep 2026". Letting go, pressing any other key, or leaving the window clears them. They never print on paper.

## Darkroom safelight

Flipping the theme toggle in the header five times inside four seconds (`SAFELIGHT_FLIPS` and `SAFELIGHT_WINDOW_MS`) puts the page under a darkroom safelight for six seconds. It's one sheet of vermilion multiplied over the viewport, so paper prints red and ink stays dark in both themes, and it never takes the pointer, so the page under it still works. A toast reads "Safelight on" and "You flipped the lights enough times to trip the safelight. It turns itself off in a few seconds.", and closing that toast with its button or with Esc turns the light off early.

The flips are read off the `dark` class on the root element, which `src/lib/theme.ts` sets, because the toggle loads late and lives in the header. Flips made while the light is on don't count toward the next one, so flipping faster can't make it flash. With reduced motion the light comes on and goes off with no fade, and it never prints on paper.

## Away tab title

Switching away from the tab changes its title to "Still on the press…", and coming back restores it, unless the page set a new title in the meantime.

## Night shift title

From midnight until 4:59am on the visitor's own clock, the away title reads "Running the night shift…" instead (`NIGHT_SHIFT_ENDS`). The hour is read when the tab is hidden, so a tab left at 4:59 keeps the night title until someone comes back to it, and the page's own title still returns either way.

## Hidden search answers

A few exact searches in the header search (Cmd or Ctrl+K) and on /search pin a written answer to the top of an unfiltered search. The match is on the whole query, lower-cased with punctuation turned into spaces, using `Object.hasOwn` so inherited prototype properties like `constructor` never match. The answers live in `HIDDEN_ANSWERS` in `src/app/api/search/route.ts`.

| Search | Answer | Links to |
| --- | --- | --- |
| monet | Monet on the home page | `/` |
| konami, konami code, cheat code, cheat codes | Konami code | `/arcade` |
| hire me, hire isaac | Get in touch | `/contact` |
| easter egg, easter eggs | Easter eggs | `/` |
| darkroom, safelight | Darkroom | `/` |
| stamp, rubber stamp | Rubber stamp | `/` |
| night shift | Night shift | `/` |
| contra, 30 lives, thirty lives | 30 lives | `/arcade` |
| teapot, 418, i'm a teapot | Teapot | `/teapot` |
| humans, humans.txt, colophon | Colophon | `/humans.txt` |
| coffee, espresso | Coffee | `/teapot` |
| hello, hey, howdy | Hello | `/contact` |
| 404, misprint | The misprint | `/404`, which is itself a 404 |
| now, what is isaac doing now, what are you doing now | What I'm doing now | `/now` |
| take me somewhere | The Site Transit Authority | `/back-room/transit` |
| 1997 | Greetings From 1997 | `/back-room/1997` |

The "Easter eggs" answer promises "a few hidden around the site, from something on the home page, to a note in the browser console, to a couple I'll leave for you to find", so it should stay roughly true as this list changes. The darkroom, stamp, night shift, 30 lives, teapot, and colophon rows each hint at one easter egg without giving the whole trigger away, and the Konami answer says that Mission Control answers the code on its own and that the code is worth trying inside the arcade too.

## The arcade

/arcade is Reactor, a standalone neon reflex game with a boot sequence ending "> ready player one.", an insert-coin screen, and a high score kept in localStorage under `arcade-reactor-hiscore-v1`. It isn't in the header, the footer, /dashboards, or /portfolio, so the ways in are the Konami toast, the stamp knock's toast, the Konami and 30 lives search answers, its normal search entry, the June 25 changelog entry, the "Building Reactor Arcade Around Timing and Feedback" article, `public/llms.txt`, and the sitemap. Its neon palette lives in its own `src/app/arcade/arcade.module.css`, outside the Catalog 97 tokens. It works on touch, and the number keys play while the grid has focus, which starting a run gives it. With reduced motion the boot typing is skipped, and a hit and a miss each turn the tile a flat colour where they would have flashed.

## 30 lives

Typing the Konami code on /arcade gives 30 lives, which is what it gave in Contra. The line in the top bar that normally reads "● ● ● INSERT COIN" changes to "> cheat accepted. 30 lives." and the lives readout changes from three hearts to a count. Entered on the boot or game over screen it waits for the next start, and entered in the middle of a run it tops the lives up on the spot. It covers one run, and that run's score stays off the saved high score, with the game over screen reading "You scored 120 with 30 lives, so the cabinet isn't counting it." It needs a keyboard.

## Teapot

/teapot answers with HTTP 418 and a short plain text note, which says the address is a teapot and can't brew coffee, and that the status code comes from RFC 2324, an April Fools' joke from 1998. It's a route handler (`src/app/teapot/route.ts`), so it has no page and no layout, and it stays out of the sitemap, which walks `page.tsx` files only. Nothing links to it except the teapot and coffee search answers and the 404 note on the coffee addresses.

## humans.txt

/humans.txt is a plain text colophon with the stack, the typefaces, the seven riso inks, the host, and the repo, plus a note pointing to the console note. It states facts about the build, so `src/lib/__tests__/humans-txt.test.ts` holds every one but the host to its source, meaning the major versions to `package.json`, the typefaces to the `next/font` imports in `src/app/layout.tsx`, the inks to the `--c97-riso-*` tokens in `catalog97.css`, and the source line to the repo's GitHub address. A major version bump or a new ink fails that test until the file is brought back in line. It names the five Catalog 97 typefaces.

## SpaceX liftoff

On /spacex-mission-control, if the page is open and visible when the countdown crosses the scheduled T-0 (within a five-second grace window), a small riso rocket rises up the screen and flies off the top, once per launch, and a status line reads "T-0 by the schedule. The snapshot can't tell me whether it flew." With reduced motion, or in print, the rocket doesn't render but the note still shows.

## Drill launch

Typing the Konami code on /spacex-mission-control flies the same rocket on demand, as many times as the code is typed, and prints a status line under the schedule that reads "That one was a drill. The code can't move the schedule, so the real rocket goes when the countdown does." The hero listens for the code itself through the shared `konami.ts` helpers, and `Catalog97EasterEggs` leaves the code to this route the way it leaves it to the arcade, so the page never goes out of register. Keys typed into a field don't count, and with reduced motion only the note shows. It needs a keyboard.

## Early kicker note

In /fantasy-football/draft-tracker, if your own team takes a kicker or a defense in round 1 or 2, a note you can dismiss says "A kicker in the first two rounds is a bold call. I'd have waited until the last round, but it's your league.", or the same idea for a defense, once per draft. The best ball tracker and the mock draft don't have it.

## Second kicker note

In the same tracker, if your own team takes a second kicker or a second defense in any round, the note says "A second kicker is a bold call. I'd want that roster spot back, but it's your league.", or the same for a defense, once per draft. When the early kicker note already ran in that draft it reads "a bold call too". `getSpecialistNote` in the same file checks the early note first, this one second, and the homer note third, and the tracker calls only that.

## Homer note

In the same tracker, the pick that gives your own team four players from one NFL team says "Four from one team. I respect the loyalty, but that bye week is going to hurt." It fires on the fourth and only the fourth, so a fifth stays quiet, it counts a defense as a player from its team, and a player with no team on the board (an unmatched one) never counts. `getHomerNote` in `src/lib/draftEarlySpecialistNote.ts`.

## The "-30-" end mark

Every post under /writing but the three with commentary ends with "-30-", the old newsroom sign that a story is over, set in poster type with an overprint shadow. It is a button (`src/components/editorial/ArticleEndMark.tsx`, labelled "‑30‑, what the end mark means", so the name starts with the mark it shows), and pressing it opens a note under the mark that explains the sign, says how long it has been since the page loaded by the tab's own clock ("under a minute", "about 3 minutes", "about an hour"), and links to the next post in the chronology, or says the post is the newest one. Pressing again closes it. The note is a status region, so it announces when it opens.

## The 404 note

The misprint reads the address it failed on, and a few addresses get a line under the lead (`src/components/NotFoundNote.tsx`, matched on the lower-cased pathname). /coffee, /cafe, /espresso, and /latte say the press can't brew coffee either and link to the teapot. Anything ending in .php, and any address that starts with /admin, /login, /signin, /xmlrpc, /wp-, /.env, or /.git, which are what scanners try, say there is no back room to log in to. The live site already sent /.env and /.git/config to this page with a 404 when I requested them on 2026-12-10, so the two dotfile addresses do reach the note. /dashboard without the s points at /dashboards, /home, /index, /index.htm, and /index.html point at the root, /resume/download points at /resume, /secret, /secrets, /hidden, /eggs, and /easter-eggs (with or without the hyphen and the final s) say the eggs don't have an address and link to a search for them, and /404 admits it is a real one. The note also has the résumé line for /cv and /resume.pdf, but nobody sees it there, since the redirects in `next.config.mjs` send /cv to /resume and /resume.pdf to `/Isaac_Vazquez_Resume.pdf` before either address can miss. Everything else gets the ordinary misprint.

## Future vintage

In /wine-cellar, typing a vintage later than the current year into the form prints "A bottle from the future. I'd open it before the paradox does." under the field while it stays that way. The note can never print in the server render, since the draft is empty there, so the year that counts is the one on the visitor's clock as they type. The field still accepts the bottle, since the cap on the input is 2100.

## Halftone split

Hovering a halftone field splits it into blue, vermilion, and saffron dots slightly off register, like a print under a loupe. As of 2026-11-02 it shows on the 404 misprint sheet and on /writing featured cards whose cover isn't a local image. Hover only.

## Splitting tens

In /blackjack-trainer, splitting a pair of tens, meaning any two cards worth ten, adds a line under the verdict that reads "Splitting tens gets a look from everyone at the table, and I'd have kept the 20." The verdict above it still grades the play the way it grades any other. The line belongs to that one decision, so the next decision or the next deal clears it, and no other split gets one. The text is `SPLIT_TENS_NOTE` in `src/app/blackjack-trainer/TableView.tsx`.

## Already there

On /bay-area-transit with Commute view on, choosing the same station for From and To prints "Those are the same station, so you're already there. It's the shortest commute on the map, and there's nothing to reverse." under the fields. The Reverse commute button was already disabled in that state without saying why. The note is a status region, it goes away as soon as the two ends differ, and it never prints before a station is chosen. `src/app/bay-area-transit/CommutePanel.tsx`.

## Not a recipe

In /recipe-finder, searching cereal, ice cubes, boiled water, or takeout replaces "No recipes match these filters." with an answer, like "Cereal is a bowl, the cereal, and then the milk. I didn't write a card for it." The match is on the whole search, lower-cased with repeated spaces collapsed, and the answers live in `NOT_A_RECIPE` in `src/app/recipe-finder/recipe-finder-client.tsx`. The answer prints in the empty state, so each of the four has to miss every recipe, and `recipe-finder-client.test.tsx` fails if a new recipe matches one. Toast, ice, and water were left out for that reason, since on 2026-12-10 they found Avocado Toast, every recipe with rice in it, and the lemonade. In the pantry view with an empty shelf the pantry prompt prints instead.

## Fifteen each

In /score-pools, in a match's detail drawer, typing 15 into both score fields, which is the highest the form takes, prints "Fifteen each is as high as this form goes. I wouldn't put points on it, but I'd watch that match." under the pick, and it stays while 15-15 is the saved pick. It prints on a locked match too, since the fields still take typing there. It states no probability and changes nothing about the pick or the recommendation. `src/app/score-pools/fixture-detail-drawer.tsx`.

## Printer's slug

Printing any page but /resume puts one line of mono type in the top right corner of the first sheet, above the name, that reads "Proof 1 of 1 · isaacvazquez.com/about", ending in the address of the page being printed. It never shows on screen. It sits inside the header's top padding and out of the flow, so it can't add a sheet, and the address comes last so a long one is what the ellipsis cuts. On 2026-12-10 I printed thirteen routes to PDF from Chromium, in portrait and in landscape, with the slug and without it, and the sheet counts matched every time. The same day I printed /about and /wine-cellar from the deploy preview through Playwright's Firefox build and through the system WebKit, with the slug and without it, and those counts matched too. How much of the address fits depends on the page margins. The line first carried a second phrase, "the screen is the final print", and through WebKit with one inch side margins the ellipsis cut the path after three letters on the four routes I tried, so the phrase came out. With the shorter line and the same margins, /about, /fintech-tools/offer-comparison, and /fantasy-football/trade-calculator printed whole, and /fantasy-football/best-ball/draft-tracker, the longest route, lost its last five letters. The Safari app itself was not checked. /resume prints without the header, as a document of its own, so it has no slug. `Catalog97EasterEggs.tsx`, and `.c97-print-slug` in `catalog97.css`.

## Lost the feed

When the browser reports that the connection dropped, a toast reads "Lost the feed" and "Your connection dropped, so the press can't pull anything new. What's already on the page stays put, and this note leaves when the connection comes back." It closes when the connection returns, with its close button or Esc, or after the same 12 seconds as the other toasts, and a different toast that is open when the connection returns stays open. It listens for the window's `offline` and `online` events in `Catalog97EasterEggs.tsx`.

## Hello header

Every page response carries an `X-Hello` header that reads "Thanks for reading the headers. The colophon is at /humans.txt, and /teapot is worth a request too." It is set beside the security headers in `src/proxy.ts`, so it rides on every address the proxy matches, which leaves out `/api/*`, the `/_next` build files, and the favicon. I saw it on the local dev server on 2026-12-10, and it has not been checked behind Netlify and Cloudflare.

## Monet's birthday

On 14 November, Monet's birthday, the header name stays painted all day without a hover, on whichever canvas the time of day picks. The day is read from the visitor's own clock when the page loads. `Catalog97Monet` sets `data-c97-monet-day` on the root element, and the hover rule in `catalog97.css` lists that attribute beside `:hover`, so the attribute stays until the next full page load. With reduced motion the drift stops the way it does on a hover. The paint is for the screen only, so a page printed that day carries the name in its plain ink. On 2026-12-10 I printed /about with the clock set to 14 November from Chromium, Playwright's Firefox build, and the system WebKit, and the name printed in ink in all three.

## Teapot's birthday

On 1 April /teapot adds a line that counts the years since RFC 2324 came out in 1998, so in 2027 it reads "Today is April 1, so the RFC turns 29 today." The day is read from the server's clock in UTC, so in California the line runs from the afternoon of 31 March to the afternoon of 1 April. The route is marked `force-dynamic` so the answer is never stored.

## Ticker ISAAC

Searching exactly Isaac or Isaac Vazquez in the stock search on /investments or /investments/before-you-buy prints "ISAAC isn't listed on any exchange, so there's no quote to pull. The closest thing I have to investor relations is the contact page." under the field, with a link to /contact, in place of the curated tickers hint. The match is `isScoutQuery` in `src/lib/siteDiscoveries.ts`, the same one the scouting report uses. It is a line of text and nothing else, so it selects no symbol, prices nothing, and never touches the holdings. `src/components/investments/StockSearch.tsx`.

## Close calls that aren't on the list

Text selection prints in the second ink (`catalog97.css`), which is ordinary styling. The 404 page is a themed misprint sheet with a one-time feed-in animation, but that's the page's normal design. `/score-pools/settings` is noindexed and left out of the sitemap, but the score pools pages link to it, and it's a utility page with nothing playful in it. There's nothing playful in robots.txt, llms.txt, or security.txt.

## The back room additions

Added on 2026-10-21. The receipt, map, gallery, retro homepage, and puzzle live under `/back-room/[discovery]`. Each destination is noindexed and absent from the sitemap. They use the normal site shell, and their components load on their own routes. Their shared rules live in `src/lib/siteDiscoveries.ts`, meaning the receipt's route names and storage key, the guestbook parser, the scouting report's search match, the painter order, and the registration check.

### Visit receipt

The footer's Print receipt link opens `/back-room/receipt`. `VisitLedger` records visits to the routes named in `VISIT_NAMES` in `src/lib/siteDiscoveries.ts`, which are the main pages and most of the public tools, in this tab's session storage under `site-visit-receipt-v1`. The receipt combines repeat visits into quantities, lists every item at $0.00, and has a PNG download and a clear button. The list has at most 40 destinations, with quantities capped at 999. Search queries, article addresses, private tools, unknown routes, and back-room routes are excluded. Restored entries are validated against the public route dictionary. Storage failures use memory, and the receipt never sends the list to a server.

### Site transit map

Searching `take me somewhere` in either site search pins a link to `/back-room/transit`. The fictional railway has the Sports Line, the Saturday Line through museums, food, wine, recipes, and travel, and the Orbital Extension through transit, earthquakes, and Mission Control. Every station is a working link, with Dashboard Junction as the shared transfer. On a phone the lines run vertically. No map provider or live transit feed is involved.

### Isaac's scouting report

Searching exactly `Isaac` or `Isaac Vazquez`, ignoring case and repeated spaces, in the redraft rankings board adds a novelty scouting card above the matching real players. It has no player ID, rank, ADP, or roster action. Leave on waivers clears the search and returns focus to the board's search control. The real ranking snapshots and draft state never include the novelty player.

### After-hours portrait gallery

The Another painter button beside the Home and About portraits cycles the same five painters as clicking the image. After all five have appeared, The gallery is open links to `/back-room/gallery`, which shows all five existing paintings uncropped at their 2:3 shape with fictional museum labels. The button shows a still painting on every screen, touch screens and reduced motion included, and works with a keyboard. Discovery resets when the portrait controls unmount. The original pointer-following reveal stays available on hover-capable devices without reduced motion until the button is pressed, since the button leaves the full still painting on the portrait until the page is left.

### Article commentary

The end mark is an expandable native details control on `building-a-wine-cellar-app`, `building-a-bart-transit-dashboard`, and `building-a-fantasy-football-rankings-platform`. Its note restates a product decision already described in that article. The text lives in `src/lib/articlePostscripts.ts`. On those three the commentary takes the place of the end mark button, and every other article keeps the button. Each new commentary entry needs an existing source or Isaac's own account of the build.

### Greetings from 1997

Searching `1997` links to `/back-room/1997`, with beveled links, a tiled background, an under-construction sign, and a decorative visitor counter fixed at 000097. Its links lead to the actual site pages. The guestbook, whose empty field suggests "Cool homepage!", stores up to 12 entries, each at most 160 characters, under `site-1997-guestbook-v1` in local storage. Entries stay in that browser, and neither Isaac nor other visitors can read them. Restored strings are validated and rendered as text. A storage failure keeps entries for the open page and says so. Clear guestbook asks once more and then removes the entries.

### Registration puzzle

The printer registration mark in the footer links to `/back-room/registration`. Four labeled sliders move the horizontal and vertical offsets of two colored ink layers relative to the fixed paper. Every offset must be within one unit of zero before a dated souvenir PNG can be downloaded. Arrow keys adjust the sliders. Reset inks restores the starting offsets. It has no timer, animation, or stored score, and reduced motion changes nothing.

### Website tasting note

The cork illustration under the Wine Cellar title reveals a fictional Château Side Project label after three clicks, taps, or keyboard activations. A note after the first inspection hints at the trigger. The label links to Recipe Finder, and Put the cork back closes it and returns focus to the cork. It never adds a bottle to the wine log or changes saved entries.
