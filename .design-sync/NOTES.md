# Sync notes

What a later run of /design-sync needs to know about this repo. The scope was set on December 21, 2026, to the shared core, meaning the Catalog 97 tokens, fonts, and classes, and 27 components that more than one page uses.

## Where it stands

The build passed every check on December 21, 2026, the previews were reviewed, and nothing was published. The artifact named in `artifact.json` was made that day and is private and empty. The next run can go straight to the driver and the plan, and it needs a fresh yes before it publishes.

Reading every file before it is sent is most of the cost of publishing. The plan put it at about 1.2 million tokens, mostly `components/lib/react.js` (1.2 MB) and `components/bundle.js` (0.7 MB, of which more than half is Next.js code behind `next/link`, `next/image`, and `next/navigation`).

`WRITING_VOICE.md` stays out of `guidelinesGlob` by choice, since most of it is about articles and email and not about building screens.

## How to build

Run these from the repo root, after the skill has staged `.ds-sync/`. The first two are `buildCmd`.

```bash
node .design-sync/gen-contracts.mjs
node .design-sync/build-css.mjs
node .ds-sync/resync.mjs --config .design-sync/config.json --node-modules node_modules --entry .design-sync/ds-entry.ts --out ./ds-bundle
```

The repo is a Next.js app with no library build, so `ds-entry.ts` is a hand-made list of what ships and `--entry` always has to be passed. To add a component, export it there, add it to `componentSrcMap`, write `previews/<Name>.tsx`, and run all three commands.

`gen-contracts.mjs` writes the props into `dtsPropsFor`, because the converter finds no types in this repo and would print every prop as unknown. It also leaves `dist/types/` and `/index.d.ts` behind, and git ignores both. It reports "no-props" for `Catalog97Header`, which is right.

`build-css.mjs` compiles `globals.css` for the synced components only. It mirrors the tokens at `:root` and `.dark`, since the artifact's token pages read nothing declared on `[data-c97]`. The converter sorts tokens by name, and it doesn't recognize `--c97-sp-*` as spacing, so the ladder is missing from the Spacing page and `conventions.md` names it. The script also takes the `.sb-team` rules out of `sports-board.css` for `SeedLadder`, because importing the whole file put a third theme called "Sb root" on the Colors page.

`ds-entry.ts` imports the compiled stylesheet itself, ahead of the components, and `config.json` has no `cssEntry`. With `cssEntry` the site's styles landed after the components' own and won where they shouldn't.

`process-shim.ts` has to stay the first import. Next.js reads `process.env` as it loads, and a browser has no `process`.

## Known warnings

`[TOKENS_MISSING]` names seven `--sb-*` and `--sl-band-*` variables. `SeedLadder` reads them from a parent, as it does on the site, and its previews and `conventions.md` show how to set them.

`[FONT_MISSING]` names Impact, Arial Narrow, Snell Roundhand, and Petit Formal Script. They are fallbacks behind Anton and Great Vibes, which ship.

A warning that isn't one of these two is new.

## Previews

- The provider in `config.json` has `inset` on, which pads small parts. `build-css.mjs` leaves headers, bands, `LeagueTableBoard`, and drawers out of that padding.
- `LeagueTableBoard` and `PointsLadder` use the Premier League snapshot and `SeedLadder` the NBA one, all dated December 21, 2026. The rest is sample content.
- `ClubDrawer` and `DetailDrawer` show one story per card, since each covers the whole card. The others marked `column` in `config.json` need the full width.
- `FollowPicker` and `StorageNotice` sit inside `ProjectWorkspace`, which holds their styles.
- Screenshots freeze the clock in 2024, so the footer reads 2024 in them. It reads the real year otherwise.
- Screenshots stop at 700px and are in the light theme. On December 21, 2026, I also looked at each card in dark and at 520px, and at `LeagueTableBoard` and `Catalog97Shell` at full height. The driver does none of that.

## Left out on purpose

`AuthorBio`, `ArticleEndMark`, and `PersonalTeams` are about one person or one page. `Catalog97ToolShell`, `ProjectBuildNote`, `Catalog97Collage`, `Catalog97Reveal`, the `Deferred*` wrappers, and `ServerIcons` are the site's own wiring.

## Re-sync risks

- `build-css.mjs` stops with an error when `globals.css` or `sports-board.css` no longer has the lines it looks for, so a change there needs the script changed too.
- A class added to `catalog97.css` reaches the bundle on its own, but `conventions.md` names classes and tokens by hand. Check those names against `ds-bundle/_ds_bundle.css` after a change to the design system.
- `fonts/` holds copies of the Google fonts that `src/app/layout.tsx` loads. A font changed there has to be replaced here.
- `preview-support.tsx` imports Next.js internals (`app-router-context.shared-runtime` and two others), which a Next.js upgrade can move.
- `globals.css` has to keep `@source not "../../.design-sync";`. Without it Tailwind scans the previews and adds their classes to the site's stylesheet.
