# Styling System

Current styling and design-token reference for the live app.

**Last updated:** 2026-11-24 · Catalog 97 is the design language of the site frame (the header, the one `main`, the footer) and the seven designed pages. Since 2026-10-11 each project route owns its design inside that frame (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`): everything a project renders inside `main` is the project's call, the `--c97-*` tokens are available there as a default and never required, and the contract a project route follows is the "Project routes" section of `DESIGN_CHECKLIST.md`. Every route renders inside `Catalog97Shell` or `Catalog97ToolShell`, and on the frame and the designed pages every colour, space, and type size comes from the `--c97-*` tokens in `src/app/catalog97.css`. The Working Instrument that came before it (the `--home-*` palette, its `.home-*`, `.section-*`, and `.tool-*` helpers, `HomeStatsPanel`, and the bridge block that aliased the old tokens onto Catalog 97 values) was deleted in the close-out of `docs/superpowers/specs/2026-09-16-catalog97-unification-design.md` on 2026-09-27, and `src/app/__tests__/catalog97-closeout.test.ts` fails if any file under `src` or `e2e` reads one of those tokens again. `/arcade` was the first route to keep its own identity, its CRT palette, which Isaac confirmed on 2026-09-27 and which since 2026-10-11 is the ordinary case for a project route. Formula 1 used to be a scoped-red exception, and since its redesign on 2026-10-12 `formula-1.module.css` declares its own `--f1-*` palette on the route root and maps the `--c97-*` tokens the shell and focus ring read onto it, while team liveries arrive as data. "Printing on paper" was added on 2026-09-29 and took in the shared grids, the seams, and the halftone the same day. The hairline spacing step, the stacking tokens, and the party inks were added on 2026-10-02, and the header's lift under an open search and the map's own stacking context on 2026-10-12. The paragraph on the fantasy football kit was added on 2026-10-13, when its eight routes joined the wide column, and the one on the three objects of `/about`, `/resume`, and `/contact` on 2026-10-19. On 2026-11-02 the file was checked against the code and corrected where it had fallen behind, from the index pages' h1 step, the polling aggregator's party tokens, and the stone status colours to the print queries of 2026-10-09, the portal targets, and the notes on SVG attributes and computed colours. A second check the same day added the band, link, image, and map classes to the vocabulary, the root's paper and touch constants, the tooltip's stacking step, the smaller poster type inside the 2026-10-19 objects, and the dark-theme print call, and corrected the motion principle, the panel and field notes, and the note on Tailwind's palette.

---

## Core principles

- One token system in the frame and on the designed pages. Components there read `--c97-*` tokens inside a `data-c97-surface`, and nothing sets a colour on a component directly. A project route may declare its own tokens (see `DESIGN_CHECKLIST.md`, "Project routes").
- Light and dark come from the same tokens, since every surface declares its dark values under `.dark`.
- One accent. `--c97-accent` marks data, state, and action (links, live dots, focus, active states) and is never a decorative wash.
- No radius and no blurred shadow in the frame or on a designed page. The one shadow there is the hard printed offset, `.c97-offset`. A project route decides for itself, in its own route CSS, since the Tailwind radius and shadow scales compile to nothing everywhere.
- In the frame and on the designed pages, CSS Modules alias the tokens (`--x-ink: var(--c97-ink)`) and never re-declare the palette as fresh hex with its own `.dark` mirror. A project route may declare a palette of its own with a light and a dark story, as `formula-1.module.css` does with its `--f1-*` properties.
- Accessible focus rings, 44px minimum touch targets, and motion that respects reduced-motion preferences, meaning numbers count up once, lines draw in once, and the only loops in the frame and on the designed pages are the skeleton's pulse and the header name's Monet drift on hover, which the reduced-motion guard stops.

---

## Source files

- `src/app/catalog97.css` holds every token and every component class. `globals.css` imports it.
- `src/app/globals.css` keeps the Tailwind wiring, including the `sm` to `2xl` variants redefined to apply on screen only, the fluid `--text-*` scale that Tailwind's `text-*` utilities read, the `@theme` micro-type sizes, and a few element defaults (focus ring, heading weight, paragraph measure, `.sr-only`, `.scroll-shadow-x`, `.tap-target`).
- `tailwind.config.ts` maps the fluid type scale and the touch helpers, and compiles the radius and shadow scales to nothing.
- `src/components/catalog97/*` holds the shells, the header and footer, the seven designed pages (`Catalog97Home.tsx` and its siblings), and the shared print shop components.

---

## The surface contract

Tokens are declared on data attributes, never on a class. `[data-c97]` sits on the page root that `Catalog97Shell` renders and carries the constants, and `[data-c97-surface]` carries the colours for one sheet. A section sets `data-c97-surface` and everything inside it reads the tokens, so a nested surface re-resolves them on its own element and dark mode is one override per surface in the stylesheet.

The surfaces are `paper`, `bone`, `stone`, `chocolate`, and `espresso`, plus the seven riso ink sheets `ink-blue`, `ink-saffron`, `ink-vermilion`, `ink-peach`, `ink-green`, `ink-teal`, and `ink-pink`. Every one declares the same set.

| Token | Use |
|-------|-----|
| `--c97-surface` | the sheet's own colour |
| `--c97-ink` | body text and strong fills |
| `--c97-ink-2` | secondary text and control boundaries (clears 3:1 as a boundary on every surface) |
| `--c97-label` | kickers, meta rows, and table headings |
| `--c97-action` | hover states |
| `--c97-accent` | the accent, for data, state, and action |
| `--c97-rule` | hairline rules and dividers |
| `--c97-field` | inputs, chips, and code, which paint paper or bone in the light theme and a near-black field in the dark |
| `--c97-panel` | `.c97-panel`, either the field's tint or a tint of the sheet, held at 4.5:1 for ink, ink-2, and label |
| `--c97-positive`, `--c97-negative`, `--c97-warning` | status text, measured at 4.5:1 on every surface but stone |
| `--c97-accent-soft`, `--c97-overlay` | a 16% accent tint and an 8% ink overlay, derived per surface |
| `--c97-chart-up`, `--c97-chart-down` | aliases of positive and negative for charts |
| `--c97-overprint` | the page's second ink, set per surface in `catalog97.css` |

On the ink sheets where a status colour cannot clear 4.5:1, the status tokens fall back to the ink, so on ink-green every status line reads as ink. Status lines on those sheets belong on a paper plate. On stone the status tokens keep their colours and measure 3.70 to 4.00 in both themes, which clears 3:1 for a dot, a bar, or text at the `--c97-fs-h2` step and up, so body-size status text on stone prints in `--c97-ink`. In the light theme fields paint a pale paper or bone `--c97-field` on every surface, so a field inside a dark or lead-ink sheet needs a paper plate too. In the dark theme the field is near-black, and saffron and peach keep a dark ink that measures 1.06:1 on it, so the plate holds in both themes, and `src/app/__tests__/catalog97-inks.test.ts` holds that list of plate sheets. On paper and bone `--c97-panel` equals `--c97-field`, which is why `.c97-field` keeps its `--c97-ink-2` bottom rule.

`src/app/__tests__/catalog97-inks.test.ts` holds the measured ratios, and `node scripts/contrastSweep.mjs <baseUrl> <routes…>` checks the routes it is given on a running server, measuring every visible text element against its background in both themes at 1440 by 900 and failing anything under 4.5:1, or under 3:1 for large text.

### Constants on the page root

`[data-c97]` also declares the fonts (`--c97-font-body` for Archivo standing in for Helvetica Neue, `--c97-font-display` for Newsreader, `--c97-font-poster` and `--c97-font-numeral` for Anton, `--c97-font-script` for the footer wordmark, `--c97-font-mono` for Fragment Mono), the six-step categorical chart ramp `--c97-chart-1` through `--c97-chart-6` with a dark ramp under `.dark`, the riso ink constants (`--c97-riso-*`) with the print black and bone (`--c97-print-black`, `--c97-print-bone`), the polling aggregator's party inks (`--c97-party-*`, under "Print shop layout"), the root's own paper (`--c97-paper-base`, which turns near-black under `.dark`), the touch-target constants `--c97-touch-y` (16px) and `--c97-touch-x` (8px), the footer wordmark's 560px frame (`--c97-wordmark-w`), the seam masks and the clip paths that replace them on paper, the grain texture, the scrim behind a drawer or sheet (`--c97-scrim`, fixed per theme so it darkens the page in dark mode too), the 1080px `--c97-container`, the 1376px `--c97-container-wide` for the dense tools, the 720px running-prose `--c97-column`, and the frozen scales below.

| Scale | Tokens |
|-------|--------|
| Spacing | `--c97-sp-0` through `--c97-sp-7`, plus `--c97-gutter` and `--c97-band-y` |
| Type | `--c97-fs-label` (the fixed 11px label), `-small`, `-body`, `-lead`, `-h3`, `-h2`, `-h1`, `-display`, `-plate`, and the print shop `-poster` and `-poster-sm` |
| Line height | `--c97-lh-display`, `-tight`, `-body` |
| Measure | `--c97-measure-tight`, `-body`, `-wide` |

Nothing may use a gap, margin, or band padding that is off the spacing ladder, and nothing is added to the type ladder. `--c97-sp-0` (`clamp(4px, 0.45vw, 5px)`) is the hairline step, for an icon beside its label and the padding inside a chip or a dense tool's cell, and only an optical nudge of 2px or less sits off the ladder. The touch-target constants sit off it on purpose, since `.c97-microlink`, `.c97-brand`, and the superscript note links and source links on `/about` pad themselves with them to reach 44px and take the padding back with an equal negative margin, so they add a hit target and no space.

Spacing that changes at a breakpoint uses token utilities at every breakpoint, the base one included, as in `p-[var(--c97-sp-1)] sm:p-[var(--c97-sp-2)]`. An inline base beside responsive utilities never works, because an inline style beats every breakpoint. A vertical stack is a flex column with a token gap, and `space-y-*` is no longer used.

### Stacking on the root

Overlays read the stacking tokens, which are declared on `:root`, above `[data-c97]`, so they resolve outside the page root too. The tooltip, the stock search listbox, and the easter egg layers portal into the `.c97-page` element and fall back to the body only on a page with no root, and a portalled layer that paints surface colours wraps itself in its own `data-c97-surface`. A route with a palette of its own can hand it to two of them. The stock search listbox portals into a root marked `data-stock-search-portal`, which Before You Buy sets, before it tries the page root, and the metric tooltip adds the class named by the nearest `data-tooltip-scope` above its trigger, which the fantasy layout sets to `ffb-scope`. Nothing sets an arbitrary z-index on an overlay.

| Token | Value | Layer |
|-------|-------|-------|
| `--c97-z-sticky` | 5 | a sticky bar inside the page, such as a route's toolbar |
| `--c97-z-tray` | 50 | trays such as the header search panel |
| `--c97-z-toast` | 55 | toasts |
| `--c97-z-drawer` | 60 | drawers |
| `--c97-z-modal` | 70 | modals |
| `--c97-z-sheet` | 80 | bottom sheets |

The metric tooltip sits one step above the sheet level, at `calc(var(--c97-z-sheet) + 1)`, because the fantasy pages open it inside their drawers and sheets. The header sits at 2 inside the page. Its search panel and scrim hang below it and can stack no higher than the header does, so `.c97-header[data-search-open]` lifts the header to one step above the tray level for as long as the search is open, which keeps the results above everything a route stacks at the tray level or below, a sticky bar, the fantasy compare tray, and the recipe finder's suggestion list included. A Leaflet map takes `.c97-basemap`, which makes the map its own stacking context, so Leaflet's pane and control z-indexes (400 and 1000) stay inside it. `src/app/__tests__/catalog97-stacking.test.ts` holds both rules.

---

## Print shop layout

The seven designed routes are laid out as risograph print runs, the method they took on 2026-09-23. The project routes printed the same way from 2026-09-25 until the 2026-10-11 project-sovereign spec released each of them to its own design inside the frame, and every one of them had moved by 2026-10-12, so the rules in this section bind the designed routes and the shell. The utility pages use the same bands and vocabulary without the poster hero. The primitives live in `src/app/catalog97.css` under "Print shop layout", and Home (`Catalog97Home.tsx`) is the reference build.

A page is a print run. It picks two lead inks from blue, saffron, vermilion, green, teal, and pink, with peach counting as a vermilion tint, and everything else is paper, bone, chocolate, espresso, or black. Green, teal, and pink joined on 2026-09-25 so the project routes could each print their own pair, and their measured ratios sit beside each `ink-*` block in `catalog97.css`. The inks stay unlabelled, since a swatch legend naming them read as decoration talking about itself and was removed on 2026-09-23. The printed plates in `public/images/home` carry their own inks and don't count against the page's two.

Sections are sheets, and a band exists because its content changes, never because the page wanted another colour. Since 2026-10-19 `/about`, `/resume`, and `/contact` are one object each on one band (`docs/superpowers/specs/2026-10-19-about-resume-contact-objects-design.md`), About a proofread document with checked notes in its margin, the résumé a letter sheet on the bone press bed, and Contact a postal reply card, and the first screen of each holds its real content. The object's root carries `data-c97-object`, which tells `e2e/layoutChecks.ts` and `scripts/layoutSweep.mjs` that the h1 inside it is inset by design, since a name on a sheet or a headline on a card does not start on the header's edge. A band that changes surface from the one above it gets `c97-sheet` with `data-seam="torn"`, or `"deckle"` for a softer edge, so its top edge tears over its neighbour. A band that continues the same surface has no seam, and the shared footer always tears over whatever sits above it.

The hero sheet opens on the poster headline with no label above it. Crop marks and a registration target were tried there and removed on 2026-09-23, because they read as decoration.

Display type is poster type. The h1 takes `.c97-poster` on Home, About, Résumé, and Contact, and since 2026-10-19 Work, Writing, and Dashboards set theirs on the `.c97-poster-sm` step, so the three index pages share one heading size with the section headings. Section h2s and closing statement lines take `.c97-poster-sm`. Both classes set Anton caps with the sheet's second ink (`--c97-overprint`) printed a few hundredths of an em off register. The ink carries the contrast and the offset is decoration. Project and article titles, and the names of things inside a page, stay in Newsreader because they name a specific thing, and body text stays in Archivo. The utility pages and articles set their h1 in Newsreader at the `.c97-display` step, and the 404 page sets its h1 in `.c97-poster`. Inside the objects of 2026-10-19 the poster face also runs smaller than the h2 step, on the résumé sheet's section headings at 14px, the heading over the questions on `/about` at the `--c97-fs-lead` step, and the name on the `/contact` stamp at 12px, each set in its page's CSS module.

Tone is a halftone screen. Hover states and empty image fields use a dot screen in the sheet's own ink (`.c97-halftone`, the tile hover), and where the device can hover, hovering a `.c97-halftone`'s parent splits its screen into the blue, vermilion, and saffron inks a little off register.

Printed things sit on an offset. Plates, thumbnails, and the primary buttons take `.c97-offset`, a hard shadow in the second ink, and a button's offset collapses when it is pressed. This is the only shadow the system allows.

Heroes and images carry information. A collage of plates is only used where each plate is a link with something of its own on it, the way Home's dashboard doors each carry a live readout (`Catalog97Collage`). A collage that only repeats a list further down the page gets cut.

Project routes no longer print this way. Every one moved to its own design inside the frame by 2026-10-12, and the close-out deleted the press rows, the `data-c97-press-second` overprint, `Catalog97ProjectHero`, and `Catalog97HeroReadouts`, so a project route renders its own root inside `Catalog97ToolShell` under the contract in `DESIGN_CHECKLIST.md`. Data colours such as liveries, line colours, and party colours stay data and never become a route's accent, and a page whose data already speaks in blue and red prints in neither. The polling aggregator's party colours are tokens on the page root, drawn from the riso blue, vermilion, and saffron, and they are data colours and never the route's own accent, so the route's ink and focus colour read as neither D nor R. Lines, swatches, bars, and coloured figures that sit straight on the sheet read the mark steps, `--c97-party-d-mark`, `--c97-party-r-mark`, and `--c97-party-tossup-mark`, which clear 4.5:1 against paper and bone in both themes and take lighter values under `.dark [data-c97]`. The measured ratios sit in the comment beside the tokens in `catalog97.css`. `DEM_COLOR` and `REP_COLOR` in `polling-aggregator-helpers.ts` read the D and R mark steps, and the generic ballot table reads the tossup mark for an even margin. The full colours, `--c97-party-d`, `--c97-party-r`, and `--c97-party-tossup`, filled the race ratings until the state grid, `getRatingBg`, and `TUP_COLOR` came out on 2026-10-10 in #581, and nothing reads them as of 2026-11-02. The 2026-09-25 spec is `docs/superpowers/specs/2026-09-25-project-specific-ui-design.md`, and `docs/superpowers/specs/2026-10-11-project-sovereign-design.md` supersedes it for how a project route is laid out.

---

## Component vocabulary

A designed page or a utility page is a sequence of `c97-band` sections, each with its own `data-c97-surface`, and each band's content sits in a `.c97-shell` (1080px). A project route may borrow these classes or write its own. The dense tools in `WIDE_TOOL_ROUTES` (`src/constants/catalog97Nav.ts`), which are Bay Area Transit, all eight fantasy football routes, Investments, and the score pools page (its tracker and settings stay on the standard column), print on the 1376px `--c97-container-wide` instead. `ConditionalLayout` marks those pages with `data-c97-wide`, and every shell on them widens together, the header's and the footer's included, so the title, the tool, and the wordmark keep one edge at every width. Content that sits outside a band pairs `.c97-shell` with `.c97-frame`, which carries the gutter itself, and the fantasy `SHELL_CLASS` is that pair. A shell is never widened inline, because its edge then misses the header's.

The eight fantasy football routes are one product on a kit of their own. `src/app/fantasy-football/layout.tsx` wraps them in a root that carries the kit's `--ffb-*` tokens and renders the product bar, the kit is `src/components/fantasy/fantasy.css`, and each page or family of shared parts adds an area sheet beside it with a class prefix of its own. Their markup borrows `c97-shell c97-frame` for the column and no other class from the vocabulary below, and their overlays read the `--c97-z-*` stacking tokens. `docs/FANTASY_FOOTBALL_KIT.md` is the reference for the kit.

| Need | Class |
|------|-------|
| Kicker, heading, standfirst, prose, meta | `.c97-kicker`, `.c97-display`, `.c97-serif` with `.c97-h2`/`.c97-h3`, `.c97-lead`, `.c97-prose`, `.c97-meta` |
| Poster type | `.c97-poster`, `.c97-poster-sm` |
| Band height | `.c97-band-tight`, `.c97-band-tall`, and `.c97-band-taller` set a band's block padding on the spacing ladder, and `.c97-band-continues` carries on the band above with no top padding |
| Ledger rows and columns | `.c97-row` and its variants, `.c97-columns`, `.c97-mosaic`/`.c97-tile` |
| Raised block | `.c97-panel` |
| Readouts | `.c97-stat` with `.c97-stat-label`, `-value`, `-delta`; `.c97-mono` and `.c97-tabular` for numerals, and `.c97-meta` sets tabular figures too |
| Tags and status | `.c97-chip` with `-positive`, `-negative`, `-warning` |
| Tables | `.c97-table` (hairline rules, tabular numerals, sticky header, and inside a `.c97-panel` the header row paints the panel) |
| Tab rows | `.c97-segmented` |
| Links | `.c97-link` inside prose, `.c97-link-heading` for a heading that is itself a link, `.c97-sectionlink` for the underlined link that closes a section, and `.c97-microlink` for an uppercase label link, which reaches 44px through padding and a negative margin |
| Buttons | `.c97-btn`, `.c97-btn-invert`, `.c97-btn-ghost` (with `aria-pressed="true"` it prints in ink with a 2px underline), `.c97-btn-outline` |
| Form controls | `.c97-field`, `.c97-check`, `.c97-range` |
| Page furniture | `.c97-article` for injected HTML, `.c97-list`, `.c97-breadcrumb`, `.c97-disclosure`, `.c97-kbd`, `.c97-skeleton`, `.c97-meter` |
| Image fields | `.c97-slot` with `.c97-slot-img` for the 35mm treatment, through `Catalog97Slot` in `Catalog97Primitives.tsx`, which keeps a flat stone, vermilion, or peach field under the photograph and prints a halftone on the field where there is none |
| Street maps | `.c97-basemap` on a Leaflet map, which washes the tiles toward the page in both themes, sizes the zoom buttons to 44px, squares the popups, and keeps Leaflet's z-indexes inside the map |
| Dense data surfaces | `.c97-dash`, which drops the paragraph and list margins |

A chip reads `--c97-chip-ink`, which the light chocolate and espresso sheets set to print black and every other surface resets, so a chip on those two sheets prints black and shows its tone through its text, while a chip on a paper plate inside them keeps that plate's tones.

Four traps come with the vocabulary. The type classes and `.c97-panel` are unlayered and set their own margin or padding, so a Tailwind margin, padding, gap, or max-width utility on the same element silently loses, and that spacing belongs in an inline style. `src/app/__tests__/catalog97-closeout.test.ts` fails on any such pair. A stack is a flex column with a token gap, since a `space-y-*` parent's margin never reaches a child whose class zeroes its margin. `.c97-lead` sets `max-inline-size: none` and `.c97-prose` sets `margin: 0`, both unlayered. `.c97-disclosure` is a collapsible details widget, so a disclaimer never goes inside it. `sticky` only pins within its parent, so a sticky rail needs a parent as tall as the content it rides beside.

---

## Tailwind integration

`tailwind.config.ts` is loaded through `@config` in `globals.css`, which is what makes class-based `dark:`, `min-h-touch`/`min-w-touch`, and the fluid `text-*` scale work. It also sets every step of the radius scale to `0` and every step of the shadow scale to `none`, so a `rounded-lg` or `shadow-sm` left in markup paints square and flat on every route, including anything outside the page root. The Catalog 97 colours are not mapped into Tailwind. Tailwind's own palette still compiles, since `@import "tailwindcss"` brings its default theme, and no file under `src` or `content` uses it as of 2026-11-02, so colour reaches Tailwind only as an arbitrary value that reads a token, as in `text-[var(--c97-ink-2)]`. Every page but a project route prefers the `catalog97.css` classes over Tailwind for type, spacing, and colour.

---

## Typography

Fonts load through `next/font` in `src/app/layout.tsx`. Newsreader, Archivo, Anton, and Great Vibes sit behind the `--c97-font-*` tokens, and Fragment Mono behind `--c97-font-mono`. Instrument Sans still loads, because Tailwind's `font-sans` names it and the root layout sets that utility on `body`. The fantasy football routes load one more file, Archivo as a variable font with its width axis, through `next/font` in `src/app/fantasy-football/layout.tsx`, and `/arcade` loads Press Start 2P and VT323 through `next/font` in its own `page.tsx`.

The fluid type tokens `--text-xs` through `--text-6xl` in `globals.css` back Tailwind's `text-*` utilities. The micro sizes `--text-3xs` (10px), `--text-2xs` (11px), and `--text-1xs` (a fixed 12px) are registered in the `@theme` block, and nothing ships an arbitrary `text-[Npx]` value. Use 10px as `text-3xs`, 11px as `text-2xs`, a fixed 12px as `text-1xs`, and a label that may scale between 12 and 14px as `text-xs`. Outside a project route the Catalog 97 type classes above come first.

Headings default to the body face at 700 with tight tracking and balanced wrapping, and take their colour from the surface they sit on. `em` sets Newsreader italic.

---

## Theme behaviour

Dark mode is class based. `next-themes` puts `.dark` on `<html>`, and every surface block in `catalog97.css` has a `.dark` counterpart, so components that read tokens adapt without any `dark:` utility. The body outside the page root paints the paper values as printed, which covers the overscroll gutter and the skip link (`.c97-skip-link`).

A theme change fades colour, background, and border over 150ms. That comes from one rule in `globals.css`, which sits in `@layer base` at zero specificity, so it is a default, and any transition a component or a utility declares replaces it. A component that transitions something else, such as `transform`, lists its colour properties too if it wants them to fade when the theme changes. `src/app/__tests__/theme-transition.test.ts` fails if the rule leaves the base layer or its zero-specificity selector.

Every state change decelerates on one curve, `--c97-ease` on `:root` in `catalog97.css`, and the plate reveal settles on the slower `--c97-ease-slow`. The `globals.css` defaults and Tailwind's transition utilities (through `--default-transition-timing-function` in `@theme`) read it too, so a hover in a CSS module and a hover from a utility move the same way. Interface state reads the token, and the generic `ease`, `ease-in-out`, and `linear` keywords stay off it. Looping keyframes such as the skeleton pulse keep `ease-in-out`, since an alternating loop needs a symmetric curve, `/arcade` keeps its own timings, and a project route may set its own. A trailing arrow in a link or button takes `.c97-arrow` (→, slides right) or `.c97-arrow-out` (↗, lifts up and right), which nudges it on hover and keyboard focus with a transform, so a button reads as live before it is pressed. Backdrop blur is never used on content that scrolls, because it repaints on every frame.

### Charts and D3

D3 and SVG fills can't read Tailwind classes, so a chart puts each token colour on its marks as a CSS variable through `.style()`, as in `.style("fill", "var(--c97-accent, currentColor)")`, and the mark follows a theme change with no redraw. `ComparisonRadarChart` and `FrontierCostContextChart` are the references for that. Resolve a colour with `getComputedStyle(svgElement).getPropertyValue('--c97-accent')` only where it feeds a computation, and read it from the chart's own element, since the colour tokens are scoped to the `[data-c97]` container and `document.documentElement` resolves none of them. An effect keyed on `useTheme().resolvedTheme` can read the old theme's colour there, because a child's effect runs before `next-themes` moves the class on `<html>` in its own effect, so after a manual toggle the chart keeps the old ink. No chart reads a computed colour as of 2026-11-02. The token reads of that kind in the code are `logConsoleNote` in `Catalog97EasterEggs.tsx`, which resolves two inks once for the console, and, since 2026-10-21, `downloadPrint` and `downloadPoster` in `src/components/discoveries/downloadPrint.ts`, which read the colours of the element they export onto a canvas. Chromium resolves `var()` in SVG presentation attributes (the investments growth bars and the retirement band computed to the token's colour on 2026-10-09), and so does WebKit, where a `<rect fill="var(--x)">` computed to the variable's colour on 2026-11-24. A Playwright probe on 2026-11-30 found the same for `fill` and `stroke` attributes in both Chromium 159 and WebKit 26.6. Gecko was not checked, so pass a resolved value to `.attr()` where the colour feeds a computation and use `.style()` otherwise. Never bake a token's hex into a constant.

The light chart ramp has four steps that read apart (chart-1, 2, 3, and 6), so a chart with more categories pairs a step with a hollow mark. Espresso and chocolate sheets print the dark ramp in both themes. A categorical palette assigns colours by position in the full sorted set and passes that set to every consumer, so a filter or a sort never recolours a series. Marks inside `role="img"` are pointer-only, and the list or table beside the chart is the keyboard path.

---

## Printing on paper

The print shop layout describes the screen. This section covers what happens when a browser prints a page, and most of its rules came out of prints measured on 2026-09-29 in three engines. Those were the system WebKit on macOS 26.3 through a `WKWebView` print operation, which is Safari's engine and not the Safari app, Playwright's builds of Firefox 153 and 155, and Playwright's headless Chromium 153. A release Firefox and the Safari app have not been checked, and `docs/TODO.md` carries that.

The grain comes off on paper. `--c97-grain-soft` is `none` under `@media print`, and every rule that paints the grain reads that token, so no surface or seam carries it in a print. Firefox's engine prints a page with no text at all when backgrounds are on and it has to repeat a vector image behind the page, and the grain was the one repeating vector image on the site. That was measured in Firefox 153 and 155. A repeating gradient does not blank the page, and an SVG that is drawn once prints too. Nothing else may repeat an SVG as a background under print media, and `e2e/print.spec.ts` fails when something does on `/`, `/about`, or `/investments`.

A photograph's treatment comes off on paper in Firefox's engine. That engine prints nothing for an element under a CSS `filter` or a `mix-blend-mode`, and the element's own text and background go with it, so the portrait on `/about` printed as the flat Stone field that sits under it, with backgrounds on and off. On a bare page with no site CSS a filtered image, a filtered paragraph, and a filtered box with a background image all printed empty in every image format I tried, and the image and the box printed once the filter was gone. An element under `mask-image`, `opacity`, `transform`, or `backdrop-filter` printed. That was measured in Playwright's builds of Firefox 153 and 155 printing to PDF, headless in both and with a window in 155, and a release Firefox has not been checked. `.c97-slot-img` sets `filter: none` under `@media print` inside `@supports (-moz-appearance: none)`, which is true in Firefox's engine alone, so the portrait, the article covers, and the author photo reach the page there without the 35mm treatment, and Chrome's and Safari's engines print them with it. The résumé's print sheet greys its logos inside `@supports not (-moz-appearance: none)` for the same reason, so in Firefox's engine the logos print in colour. `e2e/print.spec.ts` fails in Firefox when anything on `/about`, `/resume`, or an article is filtered or blended under print media. A street map's tiles carry both faults, since `.c97-basemap` filters the tile pane and Leaflet's own stylesheet blends each tile with `mix-blend-mode: plus-lighter`, and in Playwright's build of Firefox 155 the food map printed its pins on a flat field until both were off. The same `@supports` block under `@media print` sets the pane's `filter` to `none` and each tile's blend to `normal`, and `src/app/__tests__/catalog97-stacking.test.ts` holds both rules. No print of `/food-map` has gone through Firefox's engine with both rules in place as of 2026-10-12, and `docs/TODO.md` carries that check.

Paper takes the narrow arrangement. Safari's engine answers a width query with the window's width while it lays the print out at the paper's, so from a desktop window a desktop arrangement prints squeezed onto the page. On a letter page with 28pt margins its layout measured between 680 and 700px wide in portrait and between 920 and 940px in landscape from windows of 900, 1280, and 1600px alike, while its width queries answered 900, 1280, and 1600. Chrome's and Firefox's engines answer with the paper's width, which measured between 740 and 820px in portrait and between 980 and 1060px in landscape depending on the margins. So a layout that narrows with the window names print as well, as in `@media print, screen and (max-width: 900px)`, which is what `/investments` and Home's hero, collage, and work grid do, and a layout that widens with the window holds its wide rule to the screen, as in `@media screen and (min-width: 881px)`, which is what `.c97-columns`, `.c97-mosaic`, and the footer tiles do. On paper three children print in one column, whatever the window and whichever way the page is turned. Four children and the footer tiles print two across at any page width since October 9, 2026, when their two-across rules took print beside the 560px screen query, or the 700px one for a mosaic of four.

Holding that in landscape was a choice. Chrome's and Firefox's engines had room for the three-up on a landscape page and printed it until 2026-09-29, and holding the wide rules to the screen takes it from them. Isaac chose that on 2026-09-29 over container queries, which would have kept the landscape three-up at the cost of writing every wide rule twice or of moving the thresholds on screen, and over a rule aimed at Safari's engine alone. One arrangement for paper is easier to hold to, and it is the rule `/investments` already followed.

Three children stack in block flow. A grid of one column is the obvious way to stack them, and Safari's engine left a blank line inside a paragraph of "How I work" on `/about` when it printed one, as it did with a flex column, while the same children in block flow printed whole. So the paper rule sets `display: block` and spaces the children with `margin-top`, which reads `--c97-columns-gap`. A `.c97-columns` that needs a gap other than `--c97-sp-5` sets that property and never `gap` itself, since an inline `gap` does not reach the paper margin. The résumé's Education band set one, and it came out spread in Chrome's print the first time the block flow was tried. `e2e/print.spec.ts` reads the arrangement and the gap under print media at a 1600px viewport, which is the state Safari's print is in.

Nothing prints through a mask. Safari's engine does not apply a CSS mask on paper. It paints the mask's image over the element instead, so the torn seams printed as strips with the mask's black shape on top, a mask given a lime fill printed lime, and a gradient mask printed as a solid black bar. Firefox's engine does print a masked element, as the paragraph on photographs says, but in Firefox 155 it printed the seams without the shape of their mask, as straight strips. Chrome's engine was the only one that printed a mask as drawn. So on paper the seams tear with a clip path, `--c97-seam-torn-clip` and `--c97-seam-deckle-clip`, which hold the masks' own points as polygons three tiles across the sheet and printed the tear in all three engines, and the halftone comes off, since its ramp is a mask and a fade built without one printed in Chrome's engine only. `e2e/print.spec.ts` fails when anything that shows on paper carries a mask on `/`, `/about`, `/investments`, or `/writing`.

On October 9, 2026, paper gained fixed type, spacing, and gutter values taken from a 740px layout. They stay the same when the browser window changes or the page turns to landscape. Tailwind's standard responsive variants widen only on screen, and route stylesheets name screen or print on their width queries. The writing archive and résumé capabilities print in block flow, the footer tiles print with block contents inside a group kept together, and the Home and portfolio project plates load eagerly so printing does not depend on scrolling to them first. As of 2026-11-02 the writing archive is the one `.c97-print-stack` left, since the résumé redesign of 2026-10-18 prints its capabilities as a two-column ledger. The 404 tear uses the shared clip path, and the remaining decorative masks come off on paper. The responsive utility rules use [Tailwind's custom variant directive](https://tailwindcss.com/docs/functions-and-directives#custom-variant).

The `.dark` surface blocks in `catalog97.css` are not held to the screen, so a print taken in the dark theme keeps the dark sheets. Whether paper should always take the light palette is an open call in `docs/TODO.md`.

Both disclaimers and the assumptions on `/investments` have to reach the page, and `e2e/investments.spec.ts` checks that print media hides none of them.

---

## Accessibility rules

- The global `:focus-visible` ring takes the surface accent, and `catalog97.css` draws its own square ring on links, buttons, fields, and summaries.
- Buttons and links keep a 44px minimum target.
- Entrances are CSS transitions. An overlay that mounts when it opens takes `.c97-enter-fade`, `.c97-enter-slide-x`, `.c97-enter-slide-y`, or `.c97-enter-pop`, which transition in from `@starting-style`, and the reduced-motion guard holds them to 0.01ms. JS-driven motion reads `useReducedMotion()` from `src/hooks`, since the CSS guard does not stop JS-driven animation. Never fade a page or section in from opacity 0, which `src/app/__tests__/ssr-first-paint.test.tsx` checks in the server render of the tools it lists.
- `Catalog97Shell` owns the only `main` landmark, so routes never add their own, and every route exposes one page-level `h1`.
- Party and line colours, and the status colours on stone, can fall under 4.5:1 as small text, so the colour goes on a swatch and the text prints in ink.

---

## Practical rules

- Outside a project route, compose bands from the vocabulary before writing route CSS. A plain route stylesheet gives its own classes the route's prefix, because the sheet stays on the page after that route has loaded, and `src/app/__tests__/route-stylesheets.test.ts` fails when two route folders name a class that no shared sheet defines.
- A grid wrapper with no `grid-template-columns` grows its one column to the widest child's min-content and blows out the page, so give it `minmax(0, 1fr)`. A Tailwind `.grid` already gets that one column from `globals.css`, which covers the grids that set their columns only from a breakpoint up, and an auto-fit floor always carries `min(100%, Npx)`.
- `.c97-columns` and `.c97-mosaic` never leave one item alone on the last row when they hold three or four. On screen three go from one column to three at 881px, four go to two across at 560px (700px in a mosaic), and in `.c97-columns` four go to four across at 1200px. On paper three stack in block flow whatever the window, four stay two across, and a `.c97-columns` with its own gap sets `--c97-columns-gap`, which both its `gap` and the paper margin read. See "Printing on paper".
- A `.c97-btn-ghost` takes back its side padding on its start edge, so a ghost that begins a line sets its label on the column, and a boxed button or another ghost right before a ghost gives that space back on its end side. A ghost's padding is never cancelled by hand.
- A print sheet that drops a link's padding drops its margin in the same rule. `.c97-btn-ghost` takes its padding back with a negative start margin and `.c97-microlink` does on all four sides, so a link left with the margin alone starts left of its column. On the résumé that put the "G" of "Get in touch" past the edge of the page, and `e2e/resume.spec.ts` holds that label to the column under print media.
- `node scripts/layoutSweep.mjs <baseUrl>` loads the sitemap's routes against a running server, leaving out the pages under `/writing/` apart from three long posts and one topic, and adds `/search`, `/score-pools/settings`, and a 404. It measures each at phone, landscape phone, tablet, laptop, and big-monitor sizes and reports overflow, edges that miss the header's column, squeezed or clipped text, orphaned grid rows, and phone touch targets under 44px, among other checks. `--shots` adds screenshots to its contact sheet, `--scan` walks one load from 320 to 1920 in 16px steps, and `--webkit` adds Safari's engine at 390 and 1440. `e2e/layoutChecks.ts` runs the cheap part of it in CI, failing sideways scroll and holding the h1, any breadcrumb, and the footer to the header's edges at 390, 1440, and 1920.
- Do not use `transition-all` in shared primitives; transition only the properties that change.
- Portfolio and writing cards reveal role, problem space, and impact in the default scan state.
- If a route already has a visual language, extend it.
