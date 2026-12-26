import fs from "node:fs";
import path from "node:path";

// Layout rules a unit render cannot see, since jsdom loads no stylesheet.
const css = fs.readFileSync(path.join(__dirname, "..", "wine-cellar.css"), "utf8");
const rule = (selector: string) =>
  css.match(new RegExp(`\\n${selector.replace(/[.>]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";

describe("wine-cellar.css", () => {
  it("wraps a region or a wine that is one long word, so a phone never scrolls sideways", () => {
    // The region is repeated in the summary line, and the shelf prints the name, producer, and region.
    expect(rule(".wc-summary")).toMatch(/overflow-wrap:\s*anywhere/);
    expect(rule(".wc-stock-list > li")).toMatch(/overflow-wrap:\s*anywhere/);
    expect(rule(".wc-inventory")).toMatch(/grid-template-columns:\s*minmax\(0, 1fr\)/);
  });
});
