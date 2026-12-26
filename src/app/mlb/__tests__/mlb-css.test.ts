import fs from "node:fs";
import path from "node:path";

// Jest cannot lay a page out or print it, so the rules that only show there are pinned as text.
const css = fs.readFileSync(path.join(__dirname, "..", "mlb.css"), "utf8");
const printBlock = /@media print \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";

describe("mlb.css columns", () => {
  it("starts two columns only where both hold a whole club name", () => {
    expect(css).toMatch(/minmax\(min\(100%, 30\.3125rem\), 1fr\)/);
    expect(css).toMatch(/@media screen and \(min-width: 73\.75em\) \{\s*\.mlb-boards\[data-count="6"\]/);
  });

  it("leaves the Team header the same side padding as the codes under it", () => {
    expect(css).not.toMatch(/\.mlb-col-team \{[^}]*padding/);
  });
});

describe("mlb.css in forced colours", () => {
  it("fills a last-ten win, which is told from a loss by its fill alone", () => {
    expect(css).toMatch(
      /@media \(forced-colors: active\) \{\s*\.mlb-square\[data-square="W"\] \{\s*forced-color-adjust: none;[^}]*\bbackground: CanvasText;/
    );
  });
});

describe("mlb.css on paper", () => {
  it("keeps the fill of a last-ten win, which browsers drop with the other backgrounds", () => {
    expect(printBlock).toMatch(/\.mlb-square\[data-square="W"\] \{[^}]*\bprint-color-adjust: exact;/);
  });
});
