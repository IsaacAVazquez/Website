// Compiles the stylesheet the bundle ships, .design-sync/.cache/compiled-globals.css.
// Run from the repo root before package-build, whenever src/app/*.css, the synced
// components, or their classes changed:
//
//   node .design-sync/build-css.mjs
//
// 1. Runs src/app/globals.css through the repo's own Tailwind, scanning only the
//    synced components and the previews, so the bundle carries their utilities
//    and not the whole app's.
// 2. Adds a mirror of the tokens at :root and .dark. The artifact's Colors, Type
//    and Spacing pages read tokens only from there, and Catalog 97 declares its
//    own on [data-c97] and [data-c97-surface]. Inside the token scope the real
//    rules still win. clamp() steps are mirrored at their upper bound.
// 3. Drops the header's and portraits' hover paintings, which are files on the
//    site (/images/home/*.webp) and would be broken links here.

import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import assert from "node:assert/strict";

const require = createRequire(resolve("package.json"));
const postcss = require("postcss");
const tailwind = require("@tailwindcss/postcss");

const OUT = resolve(".design-sync/.cache/compiled-globals.css");
const cfg = JSON.parse(readFileSync(".design-sync/config.json", "utf8"));
const up = (path) => `../../${path}`;

// The classes also live in what the synced components import, so scan those files too.
const helpers = [
  "src/components/search/HeaderSearchPanel.tsx",
  "src/components/ui/DeferredThemeToggle.tsx",
  "src/components/catalog97/Catalog97Monet.tsx",
  "src/components/catalog97/Catalog97EasterEggs.tsx",
];
const sources = [...new Set([...Object.values(cfg.componentSrcMap).filter(Boolean), ...helpers])]
  .map((path) => `@source "${up(path)}";`)
  .concat('@source "../previews/*.tsx";');

let entry = readFileSync("src/app/globals.css", "utf8");
const swap = (from, to) => {
  assert(entry.includes(from), `globals.css no longer has ${from}`);
  entry = entry.replace(from, to);
};
swap('@import "tailwindcss";', `@import "tailwindcss" source(none);\n${sources.join("\n")}`);
swap('@import "./catalog97.css";', `@import "${up("src/app/catalog97.css")}";`);
entry = entry.replace(/^@source not .*$/gm, "");

mkdirSync(dirname(OUT), { recursive: true });
const from = resolve(".design-sync/.cache/globals.entry.css");
const { root } = await postcss([tailwind({ optimize: false })]).process(entry, { from, to: OUT });

// ── The token mirror ──────────────────────────────────────────────────────
const LIGHT = [
  "[data-c97]",
  ".c97-page [data-c97-surface]",
  '.c97-page [data-c97-surface="paper"]',
];
const DARK = [".dark [data-c97]", '.dark .c97-page [data-c97-surface="paper"]'];
const SKIP = /^--c97-(?:seam|grain)-/;

function plain(value) {
  let v = value.replace(/\s+/g, " ").trim();
  if (v === "initial") return null;
  // var(--font-c97-anton, "Anton") is the next/font variable with the family behind it.
  v = v.replace(/var\(--font-[\w-]+,\s*("[^"]+")\)/g, "$1");
  return v.replace(/^clamp\([^,]+,[^,]+,\s*([^)]+)\)$/, "$1");
}

function collect(selectors) {
  const found = new Map();
  root.walkRules((rule) => {
    if (rule.parent.type === "atrule" && rule.parent.name === "media") return;
    if (!rule.selectors.some((s) => selectors.includes(s.replace(/'/g, '"')))) return;
    rule.walkDecls(/^--c97-/, (decl) => {
      const value = SKIP.test(decl.prop) ? null : plain(decl.value);
      if (value) found.set(decl.prop, value);
    });
  });
  return found;
}

const light = collect(LIGHT);
const dark = collect(DARK);
assert.equal(light.get("--c97-sp-5"), "68px");
assert.equal(light.get("--c97-ink"), "#2b211a");
assert.equal(dark.get("--c97-ink"), "#f1ebdf");
assert(light.size > 70, `only ${light.size} tokens mirrored`);

const block = (selector, map) =>
  `${selector} {\n${[...map].map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`;

// ── The site's own pictures ───────────────────────────────────────────────
let dropped = 0;
root.walkDecls(/^--c97-(?:monet-canvas|paint)$/, (decl) => {
  if (!decl.value.includes("/images/")) return;
  decl.value = "none";
  dropped += 1;
});
// With no canvas the letters fall back to the flat ink layer under it.
assert(!/url\(["']?\//.test(root.toString()), "a site-relative url() is still in the sheet");

// SeedLadder's team buttons use .sb-team, which the NBA and NFL routes load with
// sports-board.css. Take only those rules, since the .sb-root palette in that
// file would show up as a third theme on the artifact's Colors page.
const board = postcss.parse(readFileSync("src/components/football/sports-board.css", "utf8"));
const team = board.nodes.filter((n) => n.type === "rule" && n.selectors.every((s) => s.startsWith(".sb-team")));
assert(team.length >= 3, "sports-board.css no longer has the .sb-team rules");

const css = `/* Token mirror for the artifact's token pages, written by build-css.mjs. */
${block(":root", light)}
${block(".dark", dark)}
/* Catalog97Provider's inset, for a part shown outside a page. */
[data-inset]:not(:has(.c97-header, .c97-band, .lt-root, [role="dialog"])) { padding: var(--c97-sp-2); }

${root.toString()}

${team.map(String).join("\n\n")}
`;
writeFileSync(OUT, css);
console.error(
  `✓ ${OUT}: ${(css.length / 1024).toFixed(0)} KB, ${light.size} light and ${dark.size} dark tokens mirrored, ${dropped} site pictures dropped`,
);
