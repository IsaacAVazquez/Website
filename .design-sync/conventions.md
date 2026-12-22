# Building with Catalog 97

Catalog 97 is the design system behind Isaac Vazquez's site. It reads like a printed catalog, with warm paper sheets, espresso ink, torn seams between sections, Anton poster headlines, and Newsreader for the names of things. Corners are square, and the only shadow is a hard printed offset.

## Setup

Put everything inside `Catalog97Provider`. It carries the token scope, the theme, and stand-ins for the router and image loader the components expect. Without it the header throws an error and no surface colour applies. Give it `pathname` to mark the current header link. Its `inset` prop only pads a part shown on its own, so leave it off a page.

For a page of this site, put `Catalog97Shell` inside the provider. It brings the site's own header, the one `main`, and the footer. For anything else, skip the shell and stack bands in your own `main`. A page has one `h1`. Dark mode is the class `dark` on `<html>`, which `ThemeToggle` sets, and every token has a dark value.

## Surfaces and tokens

A page is a stack of `<section className="c97-band" data-c97-surface="…">`, each with a `<div className="c97-shell">` inside. The surface sets every colour token below it, so never set a colour directly and never write hex. The surfaces are `paper`, `bone`, `stone`, `chocolate`, `espresso`, `ink-blue`, `ink-saffron`, `ink-vermilion`, `ink-peach`, `ink-green`, `ink-teal`, and `ink-pink`. Use at most two inks on a page. A band whose surface differs from the one above also takes `c97-sheet` and `data-seam="torn"`.

| Token | Use |
| --- | --- |
| `--c97-ink`, `--c97-ink-2`, `--c97-label` | text, secondary text, small labels |
| `--c97-surface`, `--c97-panel`, `--c97-field` | the sheet, a raised block, an input |
| `--c97-accent` | data, state, and action only |
| `--c97-rule` | hairlines |
| `--c97-positive`, `--c97-negative`, `--c97-warning` | status |
| `--c97-chart-1` to `--c97-chart-6` | chart series |
| `--c97-sp-0` to `--c97-sp-7` | every gap, margin, and padding |

| Class | Use |
| --- | --- |
| `c97-poster`, `c97-poster-sm` | poster headline, section heading |
| `c97-display`, `c97-serif` with `c97-h2` or `c97-h3` | quieter page title, names of things |
| `c97-kicker`, `c97-lead`, `c97-prose`, `c97-meta` | label, standfirst, running text, metadata |
| `c97-columns`, `c97-row`, `c97-panel`, `c97-table` | layout and data |
| `c97-stat` with `c97-stat-label`, `c97-stat-value` | one figure |
| `c97-chip`, `c97-field`, `c97-check` | tags and form controls |
| `c97-btn`, `c97-btn-ghost`, `c97-btn-outline`, `c97-offset` | buttons, and the printed offset |

Write your own layout as inline styles that read these tokens. The stylesheet holds only the Tailwind utilities the components use, so a Tailwind class you add will probably do nothing. The type steps shrink on small screens, and the token pages list each at its largest. The spacing steps shrink too, and they run from 5px to 132px at their largest. They are in `components/bundle.css` and not on the token pages.

## Parts that need something around them

`SeedLadder` reads `--sb-ink`, `--sb-ink-2`, `--sb-rule`, `--sb-rule-strong`, and `--sl-band-0` to `--sl-band-2` from a parent, and `seedLadder` builds its data. Its README has both. `FollowPicker` and `StorageNotice` take their styles from `ProjectWorkspace`. `LeagueTableBoard` is a whole page section with its own `h1` and palette. `StatFascia` lays out four figures to a row and shows a grey cell for each one missing, so give it four or eight.

## Where the detail is

Read `components/bundle.css` before styling, `components/<Name>/README.md` for examples, and `components/index.d.ts` for props. The guidelines were written for the site's code, so the `src/` paths, scripts, and tests they name aren't here. The scores and prices in the examples are sample content.

```jsx
const { Catalog97Provider, ModernButton, StatFascia } = window.Catalog97;

<Catalog97Provider>
  <main>
    <section className="c97-band" data-c97-surface="paper">
      <div className="c97-shell" style={{ display: "grid", gap: "var(--c97-sp-3)" }}>
        <h1 className="c97-poster">Season pulse</h1>
        <p className="c97-lead">Arsenal lead by six points after sixteen matches.</p>
        <StatFascia
          items={[
            { eyebrow: "Points", metric: "37" },
            { eyebrow: "Won", metric: "11" },
            { eyebrow: "Goals for", metric: "28" },
            { eyebrow: "Goal diff", metric: "+14" },
          ]}
        />
        <div><ModernButton variant="accent">Open the table</ModernButton></div>
      </div>
    </section>
  </main>
</Catalog97Provider>
```
