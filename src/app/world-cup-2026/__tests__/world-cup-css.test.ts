import fs from "node:fs";
import path from "node:path";

const css = fs.readFileSync(path.join(__dirname, "..", "world-cup.css"), "utf8");

/** The body of the first rule for `selector` inside `block`. */
function rule(block: string, selector: string): string {
  const start = block.indexOf(`${selector} {`);
  return start === -1 ? "" : block.slice(start, block.indexOf("}", start));
}

describe("world-cup.css", () => {
  // The team card runs taller than a 768px window, and a stuck column that
  // cannot scroll keeps its last results below the fold.
  it("lets the pinned team column scroll inside a short window", () => {
    const wide = css.slice(css.indexOf("@media screen and (min-width: 80em)"));
    const aside = rule(wide, ".wcup-aside");

    expect(aside).toMatch(/position:\s*sticky/);
    expect(aside).toMatch(/max-height:\s*calc\(100dvh - 2 \* var\(--c97-sp-4\)\)/);
    expect(aside).toMatch(/overflow-y:\s*auto/);
  });

  it("tints the pinned team's ledger rows without touching the table rows", () => {
    expect(rule(css, ".wcup-panel div[data-selected]")).toMatch(/background:/);
  });

  // The dots tell the qualifying places from the rest by colour alone to the eye, and a forced
  // palette paints none of them.
  it("keeps the zone dots' own colours in a forced palette", () => {
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));

    expect(rule(forced, ".wcup-zone")).toMatch(/forced-color-adjust:\s*none/);
  });

  it("gives the team lookup a height Safari keeps", () => {
    expect(rule(css, ".wcup-select")).toMatch(/[^-]height:\s*max\(44px, 2\.75rem\)/);
  });

  it("keeps the column labels' type off the row headers", () => {
    expect(rule(css, ".wcup-table :where(thead) th")).toMatch(/text-transform:\s*uppercase/);
    expect(rule(css, ".wcup-table tbody th")).toMatch(/text-align:\s*left/);
  });

  // A 22px flag and its gap take 30px from each name, which is the room
  // "Bosnia-Herz" and "Switzerland" need at 320 and 360px.
  it("drops the ledger's flags on the narrowest phones and keeps the tables' crests", () => {
    const narrow = css.slice(css.indexOf("@media screen and (max-width: 23.375em)"));

    expect(rule(narrow, ".wcup-panel div.grid img")).toMatch(/display:\s*none/);
    expect(css).not.toMatch(/\.wcup-crest\s*\{[^}]*display:\s*none/);
  });
});
